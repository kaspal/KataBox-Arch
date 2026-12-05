# Solução comentada

## Para onde vai a carga

Toda requisição de exclusão segue o mesmo caminho: o App Server a publica, um Worker a pega e escreve em três armazenamentos, um de cada vez. O Worker segura a vaga o tempo todo: 100 ms de trabalho próprio, cerca de 50 ms para a Tabela lakehouse, cerca de 300 ms para o Data warehouse e alguns milissegundos para o DynamoDB, então cerca de 0,46 s por exclusão. A 20 por segundo, isso mantém cerca de 20 × 0,46 ≈ 9 vagas de Worker ocupadas, e 20 × 0,3 = 6 vagas do Data warehouse.

Dois números definem a velocidade com que as exclusões são feitas: as vagas de Worker (exclusões em andamento ao mesmo tempo ÷ tempo por exclusão) e as vagas do Data warehouse (cada instância termina no máximo 8 ÷ 0,3 s ≈ 27 exclusões por segundo). O mais lento dos dois é a velocidade do pipeline. As chegadas acima dele não são recusadas; elas esperam na fila, e o prazo é sobre quanto tempo elas esperam.

Os testes ocultos pressionam cada número:
- **Uma notícia sobre privacidade viraliza** triplica as requisições para 60 por segundo por 40 segundos, a partir do segundo 10. Isso exige cerca de 60 × 0,3 = 18 vagas do warehouse e 60 × 0,46 ≈ 28 vagas de Worker.
- **As reescritas da tabela do lago ficam lentas** soma 3 s a cada escrita na Tabela lakehouse por 50 segundos, a partir do segundo 15. Nada mais muda, mas cada exclusão agora segura a vaga de Worker por cerca de 3,5 s: a 20 por segundo, são cerca de 70 vagas ocupadas.

## O design de referência

O cliente web chama os App Servers Go (2 instâncias, o padrão), que publicam em uma Queue Amazon SQS com "Máximo de novas tentativas" em 8 e uma Fila de mensagens mortas conectada a partir dela com Publicar. 8 Workers Celery com a concorrência padrão de 8 (64 vagas) a consomem e escrevem em uma Tabela lakehouse Apache Iceberg, em um Data warehouse Snowflake com 2 instâncias (16 vagas) e em um Armazenamento NoSQL DynamoDB. Custa cerca de US$ 3.947 por mês: US$ 2.920 do Snowflake, US$ 560 dos Workers, US$ 236 do armazenamento da tabela do lago, US$ 140 dos App Servers, US$ 60 do SQS e US$ 31 do DynamoDB. Um dia normal tem p99 de cerca de 1,2 s; os Workers ficam 16% ocupados e o warehouse 40%.

Durante o pico, 60 requisições por segundo encontram um warehouse que termina cerca de 50. A fila cresce cerca de 10 por segundo por 40 segundos, mais ou menos 400 requisições, e depois se esvazia a cerca de 30 por segundo quando o pico termina. As últimas requisições do pico esperam cerca de 10 s: o p99 é de cerca de 11,6 s, bem dentro de 30 s. O design não tem espaço para o pico inteiro, e não precisa: precisa de uma fila acumulada que se esvazie antes de envelhecer.

Quando o lago fica lento, as 64 vagas de Worker terminam cerca de 64 ÷ 3,5 ≈ 18 exclusões por segundo, perto das 20 que chegam. Uma pequena fila acumulada se forma e se resolve: o p99 é de cerca de 7,5 s.

As novas tentativas e a Fila de mensagens mortas estão lá para falhas: nenhum teste oculto faz um armazenamento falhar, e nenhuma requisição da referência é repetida. Com 8 novas tentativas, uma requisição continua tentando por cerca de 2 minutos, tempo suficiente para aguentar um armazenamento reiniciando, e o que ainda falhar espera na Fila de mensagens mortas em vez de se perder. Uma exclusão é segura para repetir: excluir um usuário que já sumiu de um armazenamento não muda nada.

Não há desafio de custo para este problema: a busca encontrou um design a 91% do custo da referência (US$ 3.597), não abaixo dos 80% de que um desafio precisa.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é o mesmo caminho com os padrões: 2 Workers Celery (16 vagas), uma instância Snowflake (8 vagas), 3 novas tentativas e nenhuma Fila de mensagens mortas. Custa cerca de US$ 2.067 por mês e passa em "Um dia normal" com p99 de cerca de 1,4 s. Mas já está ocupada: os Workers ficam 69% ocupados e o warehouse 81%.

No pico, a única instância do warehouse termina cerca de 25 exclusões por segundo enquanto chegam 60. A fila cresce cerca de 35 por segundo, umas 1.400 requisições quando o pico termina, e depois se esvazia a só cerca de 5 por segundo. As requisições esperam mais de um minuto, e o p99 é de cerca de 62,5 s. Adicionar uma segunda instância de warehouse não basta sozinho: 16 vagas de Worker não comportam as 28 exclusões em andamento de que o pico precisa, e o p99 continua em cerca de 41 s.

Quando o lago fica lento, cada exclusão segura uma vaga de Worker por cerca de 3,5 s, e 16 vagas terminam menos de 5 por segundo enquanto chegam 20. Nada falha e nada se perde: as requisições só esperam, e o p99 é de cerca de 38 s. Oito Workers sozinhos resolvem este teste (p99 de cerca de 8,6 s), mas não o pico.

A lição é esta: um prazo é um problema de vazão. Encontre a etapa mais lenta (as vagas de Worker quando um armazenamento fica lento, o warehouse quando o tráfego dispara), dê a ela espaço suficiente para que uma fila acumulada se esvazie bem dentro do prazo, e lembre que um armazenamento lento segura as vagas de que as exclusões de todos os outros armazenamentos precisam. Um design com 4 Workers e 2 instâncias de warehouse também passa, mas o lago lento empurra o p99 dele para cerca de 27 s, com pouca folga.

## O que o simulador deixa de fora

Nada é apagado de verdade. Uma exclusão são três chamadas de escrita com custo fixo; o simulador não encontra as linhas do usuário, não reescreve os arquivos da tabela do lago e não verifica se algum dado sumiu. Em uma tabela Iceberg, Delta ou Hudi real, uma exclusão reescreve todo arquivo que tenha uma das linhas do usuário (ou escreve arquivos de exclusão que são mesclados depois), e snapshots antigos ainda guardam os dados até expirarem e serem limpos. Esses custos dependem do layout da tabela e não são modelados; o teste do "lago lento" os representa como tempo extra por escrita.

Pipelines de apagamento reais agrupam o trabalho: juntam as requisições de um dia e rodam uma exclusão por tabela para todas elas, o que é muito mais barato do que uma reescrita por usuário. O simulador não agrupa escritas, então este problema dimensiona o caminho por requisição. Backups, logs, caches e cópias mantidas por parceiros também guardam os dados do usuário, e nenhum deles está aqui.

O Worker escreve nos três armazenamentos um depois do outro. Um design real poderia dar a cada armazenamento a própria fila e os próprios Workers, para que um lago lento não segure as exclusões do warehouse e do DynamoDB; o simulador roda as chamadas de quem chama em ordem, então aqui um armazenamento lento deixa toda exclusão lenta.

O prazo está em escala: 30 segundos representam 24 horas, e os testes duram um ou dois minutos. Em um dia real, a mesma conta vale com números maiores: uma fila acumulada que cresce por horas ainda precisa se esvaziar antes de a requisição mais antiga completar 24 horas.

## Coisas para testar

- Reduza para 4 Workers e execute o lago lento de novo; depois tente um grupo de escalonamento automático para os Workers e veja quanto tempo ele leva para reagir.
- Aumente a "Concorrência por instância" do Data warehouse em vez de adicionar uma instância, e compare o custo.
- Dê aos 2 Workers padrão uma "Concorrência por instância" de 32 em vez de adicionar instâncias, e compare o custo: as vagas deles passam a maior parte do tempo esperando os armazenamentos.
