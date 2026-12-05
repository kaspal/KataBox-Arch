# Solução comentada

## Para onde vai a carga

200 corridas por segundo é pouco trabalho para o serviço de corridas e para o Kafka. Cada corrida custa ao processador duas escritas, o saldo no PostgreSQL e a linha no livro-razão, cerca de 60 ms no total, e um slot espera as duas. Então um slot move cerca de 15 corridas por segundo: 200 corridas precisam de cerca de 14 slots ocupados, e as 400 da sexta à noite cerca de 27, mais a fila acumulada que cada queda deixa. As partições do Stream precisam igualar os slots, já que uma partição entrega uma corrida de cada vez.

A queda é a questão real. O processador salva sua posição no stream a cada checkpoint. Quando ele é derrubado, reinicia a partir do último e processa de novo todas as corridas desde então. O livro-razão tem dedup: uma segunda linha para o mesmo id de corrida é descartada. O saldo não tem: o processador soma os ganhos da corrida ao saldo do motorista, e somar de novo soma de novo. Então, depois de uma queda, o livro-razão está certo e os saldos estão altos demais, e os dois deixam de bater. Exatamente uma vez é uma propriedade do efeito inteiro, não de uma tabela: todo destino que o processador grava precisa transformar um registro repetido em uma operação sem efeito. Para um total acumulado, isso significa guardar os ids de corrida já aplicados e atualizar o saldo só para um novo, na mesma transação.

Um consumidor que caiu também segura suas partições. O stream espera o seu timeout de sessão (45 s por padrão) antes de entregá-las ao processador reiniciado, e as corridas nelas esperam também.

## O design de referência

Um AWS ALB envia os eventos de corrida para 2 App Servers Go, que os publicam em um Stream Apache Kafka com 48 partições e um Timeout de sessão de 10 s. Um Stream Processor Apache Flink com 12 instâncias (48 slots) e um Intervalo de checkpoint de 10 s grava cada corrida nos saldos PostgreSQL e no livro-razão Apache Iceberg, os dois com "Escritas idempotentes (dedup)" ligado. Isso custa cerca de US$ 1.465 por mês: US$ 25 pelo ALB, US$ 140 pelos App Servers, US$ 153 pelo Kafka, US$ 840 pelo Flink, US$ 260 pelo PostgreSQL e US$ 47 pelos 2 TB do livro-razão.

Em uma noite normal o p95 do fim da corrida até as duas escritas é de cerca de 0,15 s, e o processador fica cerca de 29% ocupado.

"O processador de ganhos cai" derruba o processador aos 50 s por 10 s, em uma execução de 120 s. As corridas esperam no Kafka e nenhuma se perde. No reinício o processador processa de novo as corridas desde o último checkpoint, e os dois destinos descartam as repetições: nenhuma corrida é contada duas vezes. O p95 sobe para cerca de 5,9 s enquanto a fila acumulada esvazia.

"Sexta à noite" dobra as corridas de 20 s a 70 s e derruba o processador duas vezes, aos 35 s e aos 55 s, por 5 s cada. Cada reinício repete nos dois destinos, e os dois ignoram as repetições. O p95 chega a cerca de 6,0 s, contra um limite de 30 s.

O Timeout de sessão de 10 s é a outra mudança em relação aos padrões. Com os 45 s padrão, as partições do processador morto ficam bloqueadas muito depois de ele voltar: a queda única ainda passa, com um p95 de cerca de 6,3 s, mas as duas quedas da sexta à noite em pleno pico levam o p95 a cerca de 34,5 s (veredito "SLO violado"). O checkpoint de 10 s não muda as duplicatas (o dedup as zera em qualquer intervalo); ele limita quanto trabalho cada reinício refaz.

Para o desafio de custo, a busca encontrou um design a cerca de 57% do custo da referência (US$ 835): um App Server, 5 instâncias Flink (20 slots) e Amazon Aurora PostgreSQL, com as mesmas configurações de stream e os dois destinos idempotentes. A meta é 60% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos cards e a mesma capacidade, o checkpoint de 10 s e o timeout de sessão de 10 s. Ela confia na equipe do livro-razão: o livro-razão tem dedup, então "o destino é idempotente". A atualização do saldo continua sendo um incremento simples. Custa os mesmos US$ 1.465 e passa em "Uma noite normal": sem queda nada é repetido.

Quando o processador cai, ele repete as corridas desde o último checkpoint. O livro-razão as descarta; os saldos as somam de novo: cerca de 1.981 corridas contadas duas vezes (veredito "Requisições descartadas"; o limite é 0), cada uma um motorista pago duas vezes por uma corrida. Na sexta à noite, duas quedas durante o pico repetem cerca de 4.969.

Fazer checkpoint com mais frequência não resolve. Com um checkpoint a cada segundo a queda ainda conta cerca de 238 corridas duas vezes, e a sexta à noite cerca de 820. O intervalo define quantos motoristas recebem a mais, nunca se recebem.

A questão é esta: um processador de streams com checkpoints entrega cada registro pelo menos uma vez a cada um dos seus destinos, e depois de uma queda alguns registros mais de uma vez. Exatamente uma vez é o efeito de ponta a ponta, então só vale quando todo destino aplica uma repetição como operação sem efeito: um upsert com o id do registro como chave onde o destino é uma tabela de linhas, e um registro dos ids aplicados onde o destino é um total acumulado. Um destino idempotente ao lado de um que não é ainda paga duas vezes.

## O que o simulador deixa de fora

O simulador conta um registro repetido como duplicata a menos que todo armazenamento de dados que o processador grava tenha dedup; ele não modela um saldo que está certo em uma tabela e errado na outra, nem a conciliação que encontraria a diferença. Destinos transacionais exatamente uma vez não são simulados: o commit em duas fases do Flink com o destino Iceberg e com um banco de dados transacional seria outro caminho para o mesmo efeito, ao preço de resultados que só aparecem a cada checkpoint. O dedup é de graça aqui; uma tabela real de ids de corrida aplicados custa uma escrita e uma consulta de índice por corrida, e precisa de limpeza depois de alguns dias. A recuperação em si (restaurar o estado, rebobinar o stream) não leva tempo, e as novas tentativas do próprio serviço de corridas não são modeladas.

## Coisas para testar

- Desligue o dedup nos saldos da referência e rode a queda com um Intervalo de checkpoint de 1 s, 10 s e 60 s: as duplicatas diminuem com o intervalo, mas nunca chegam a zero.
- Volte o Timeout de sessão da referência para 45 s e rode "Sexta à noite": as duplicatas ficam em zero, mas o p95 sobe para cerca de 34,5 s.
- Monte o design do desafio (5 instâncias Flink, um App Server, Aurora) e rode "Sexta à noite" para ver como ele tem pouca folga.
