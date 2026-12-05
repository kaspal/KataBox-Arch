# Solução comentada

## Para onde vai a carga

400 cliques por segundo não é muito tráfego para o coletor nem para o Kafka. O trabalho está no Processador de streams, e ele tem dois custos.

O primeiro é o processamento. Uma janela deslizante de 60 s que desliza a cada 1 s atualiza 60 resultados para cada clique, então cada clique custa 60 registros simples: 400 × 60 = 24.000 registros por segundo, um pouco mais que uma vaga a 20.000 por segundo. Com quatro vezes os usuários, são 96.000 registros por segundo, cerca de 5 vagas.

O segundo é o estado. Todo usuário com um clique nos últimos 60 s tem uma sessão aberta: 400 × 60 = 24.000 sessões. A 128 KB cada, são 24.000 × 128 KB ≈ 2,9 GB. Se Memória × Instâncias for menor, o estado transborda para o disco e cada registro leva 4 vezes mais. O transbordo transforma essas 5 vagas em 20.

Depois vem a queda. Um processador de streams salva o progresso (o estado e a posição no stream) a cada checkpoint. Quando ele morre, reinicia a partir do último checkpoint e processa de novo tudo o que veio depois, então esses resultados chegam à tabela de sessões uma segunda vez. O Intervalo de checkpoint define quanto isso pode ser: a 400 cliques por segundo, um intervalo de 10 s repete no máximo cerca de 4.000 resultados, um intervalo de 600 s até 240.000.

## O design de referência

2 App Servers Go escrevem os cliques em um Stream Apache Kafka com 12 partições. Um Processador de streams Apache Flink com 3 instâncias (4 vagas cada, então 12 vagas, uma por partição) o lê com Janela `sliding`, Duração da janela 60 s, Deslocamento 1 s, Atraso do watermark 5 s, Estado por chave 128 KB, Memória 8 GB e Intervalo de checkpoint 10 s. Ele escreve cada sessão em um Armazenamento NoSQL ScyllaDB com "Escritas idempotentes (dedup)" ativado: uma sessão recebe upsert por usuário, então escrever o mesmo resultado de novo não muda nada. Isso custa cerca de US$ 1.503 por mês: US$ 140 dos App Servers, US$ 153 do Kafka, US$ 210 do Flink e US$ 1.000 do ScyllaDB.

O estado de 2,9 GB cabe com folga em 3 × 8 GB = 24 GB. É muito mais do que o estado de hoje precisa, e é de propósito: com quatro vezes os usuários, o estado real seria de cerca de 11,7 GB, e ainda cabe. Um dia normal tem p95 de cerca de 5,9 s do clique até a tabela (até um segundo esperando o próximo deslocamento, mais o watermark de 5 s), sem erros, e o processador fica cerca de 15% ocupado.

"O processador de streams cai" derruba o Processador de streams aos 50 segundos, por 10 segundos, em uma execução de 120 segundos. Os cliques esperam no Kafka e nada se perde. No reinício, o processador repete a partir do último checkpoint, mas o sink deduplica, então a execução não conta duplicatas. Mesmo sem dedup, o checkpoint de 10 s mantém a repetição abaixo do limite: uma variante da referência sem dedup repete cerca de 4.000 resultados.

"Quatro vezes mais usuários" roda o teste inteiro a 1.600 cliques por segundo. O processador trabalha cerca de quatro vezes mais, por volta de 60% ocupado, e o p95 continua em cerca de 5,9 s sem erros.

Para o desafio de custo, a busca não encontrou nenhum design abaixo de 80% do custo da referência (o melhor chegou a 86%), então este problema não tem desafio de custo. O Armazenamento NoSQL é a maior parte da conta, e o processador já é barato.

## Por que a primeira tentativa falha

Uma primeira tentativa comum tem a mesma forma, mas dimensiona o processador como um job pequeno: um Processador de streams Apache Flink com 2 instâncias de 1 GB de Memória, o Intervalo de checkpoint em 600 s ("checkpoints são caros, faça raramente") e um Armazenamento NoSQL ScyllaDB sem dedup. Custa cerca de US$ 1.433 e passa em "Um dia normal" com p95 de cerca de 5,9 s.

Ela já transborda em um dia normal: 2,9 GB de estado não cabem em 2 × 1 GB, então cada registro fica 4 vezes mais lento. O processador fica cerca de 74% ocupado onde a referência fica 15%, e nada mostra isso ainda.

Com quatro vezes os usuários, ela precisa de cerca de quatro vezes isso, mais ou menos três vezes o que as 8 vagas dela conseguem. O Kafka guarda os cliques, então nenhum se perde, mas a fila acumulada cresce durante o teste inteiro: o p95 sobe para cerca de 59 s contra um limite de 10 s (veredito "SLO violado"). Dar a ela a memória resolve: o mesmo design com 8 GB de Memória passa, e também um com 3 instâncias de 1 GB, porque 3 GB bastam por pouco para 2,9 GB.

A queda também a quebra. O checkpoint de 600 s ainda não chegou quando o processador morre aos 50 s, então ele repete tudo o que fez desde o início: cerca de 20.300 resultados escritos duas vezes na tabela de sessões, mais de três vezes o limite de 6.000 (veredito "Requisições descartadas"). O mesmo design com um checkpoint de 10 s repete cerca de 4.000 e passa.

A lição é esta: um processador de streams com estado é dimensionado tanto pelo estado quanto pelos registros. Calcule chaves × bytes por chave, dê memória com espaço para crescer, e lembre que um job que transborda pode parecer saudável até a carga subir. E o intervalo de checkpoint é quanto trabalho você aceita refazer depois de uma queda; um sink idempotente torna o trabalho refeito inofensivo.

## O que o simulador deixa de fora

O simulador não tem janelas de sessão. As sessões aqui são uma janela deslizante de 60 s representando um intervalo de inatividade de 30 minutos, então o tempo está em escala reduzida, e o número de sessões abertas são os cliques em uma janela (no máximo o número de usuários). O tamanho do estado é calculado a partir do pico declarado de 400 cliques por segundo, não do tráfego de um teste, então em "Quatro vezes mais usuários" o estado não cresce; o que cresce é o trabalho, e um processador que transborda não consegue acompanhar. O transbordo é um fator fixo de 4 vezes mais lento, uma escolha de modelagem; backends de estado RocksDB reais degradam de forma mais gradual. Checkpoints não custam nada aqui: checkpoints reais levam tempo, I/O e armazenamento, e é por isso que as equipes não fazem checkpoint a cada segundo. Sinks transacionais exatamente uma vez não são simulados; em vez disso, o simulador conta as duplicatas. Uma instância de Processador de streams custa o mesmo seja qual for a Memória, então mais memória é grátis aqui; em um cluster real, não é. O tempo de recuperação depois de um reinício (restaurar o estado a partir do checkpoint) não é simulado.

## Coisas para testar

- Dê à referência 2 instâncias de 1 GB de Memória e execute "Um dia normal". Passa, mas compare a carga do processador (cerca de 74%) com os 15% da referência.
- Desligue o dedup na referência e execute a queda com um Intervalo de checkpoint de 10 s, 30 s e 60 s. Veja as duplicatas crescerem com o intervalo.
- Mude o Deslocamento para 5 s. O processador faz um quinto do trabalho, mas cada sessão é atualizada só a cada 5 s e 2.000 resultados chegam ao Armazenamento NoSQL de uma vez: o p95 sobe para cerca de 9,9 s, bem no limite.
