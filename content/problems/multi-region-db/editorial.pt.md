# Solução comentada

## Para onde vai a carga

A 3.000 requisições/s, cerca de 2.700 são consultas e 300 são escritas. O DNS as distribui por três regiões, cerca de 1.000 por segundo cada. Um membro PostgreSQL responde a cerca de 20.000 consultas por segundo, então um membro por região tem espaço de sobra. A capacidade não é o problema.

O problema é onde vivem as cópias de um pedido, e quando um commit conta como feito:

- **Leituras** são rápidas quando cada região tem o seu próprio membro: um App Server lê na sua própria região em cerca de 10 ms.
- **Escritas** vão todas para o primário. De outra região, são 70 ms em cada sentido.
- **Durabilidade.** Por padrão, um commit é confirmado antes de qualquer outra região o ter. Se a região do primário apaga, os pedidos que ele confirmou nos seus últimos 50 ms não existem em nenhum outro lugar.

É aqui que o problema difere de Sobreviver à queda de uma região: lá, algumas escritas perdidas depois de um failover eram aceitáveis. Aqui um pedido confirmado precisa sobreviver.

## O design de referência

O DNS do Route 53 distribui os clientes por três regiões: us-east, eu-west e ap-south. Cada uma tem um AWS ALB, um App Server Go, a Orders API, com as 2 instâncias padrão, e um membro PostgreSQL. O primário fica em us-east; os membros em eu-west e ap-south são réplicas conectadas a ele com arestas Replicate, e cada App Server lê o membro da sua própria região. Isso custa cerca de US$ 1.307 por mês, dos quais o DNS é cerca de US$ 32.

A única prop que mudou é **`sync`: `quorum`** (padrão `none`), nos três membros, para que o membro que for o primário espere uma maioria. Com três membros, uma maioria é o primário mais uma réplica. Um commit só é confirmado depois que a réplica mais próxima, em outra região, o tem: uma ida e volta de cerca de 140 ms.

Essa ida e volta é o preço, e ela aparece no p95. Uma escrita de us-east leva cerca de 150 ms. Uma escrita de eu-west ou ap-south primeiro atravessa até o primário e volta, depois espera o quórum: cerca de 290 ms. Essas escritas são cerca de 6,7% de todas as requisições, mais de 5%, então o p95 é uma delas: cerca de 292 ms, dentro de 450 ms. As consultas continuam locais, perto de 10 ms.

"A região do primário apaga" perde us-east aos 30 segundos, de vez, em uma execução de 120 segundos. Ele permite 6% de erros e um p95 de 1 s, e nenhum pedido confirmado pode ser perdido. As requisições enviadas a us-east falham até os health checks perceberem, e as escritas falham até uma réplica ser promovida depois do tempo de failover padrão do PostgreSQL, de 30 segundos. Cerca de 3% das requisições falham, e nenhum dos pedidos confirmados se perde: cada um já estava em outra região antes de ser confirmado. O novo primário ainda tem um parceiro para o seu quórum, a terceira região, então os commits continuam.

"A região de uma réplica apaga" perde eu-west no lugar. O primário ainda tem ap-south para o seu quórum, então os commits nunca param, e só falham as requisições enviadas a eu-west antes de os health checks perceberem: cerca de 0,6%.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém os App Servers em três regiões, mas o banco de dados em uma: um primário PostgreSQL e um standby, os dois em us-east. Toda consulta vinda de eu-west e ap-south atravessa até us-east e volta, ocupando um slot do App Server por cerca de 150 ms, então esses App Servers precisam de 4 instâncias cada. Custa cerca de US$ 1.467 por mês e passa em "Dia normal" com um p95 perto de 168 ms.

Quando us-east apaga, o banco de dados vai junto, primário e standby. Nada pode ser promovido, e a partir dos 30 segundos toda requisição falha: cerca de 75% de erros no total, e 17 pedidos confirmados se perdem.

A segunda tentativa é a de Sobreviver à queda de uma região: um membro em cada região, com a replicação no padrão. Custa os mesmos US$ 1.307 da referência, o seu p95 é menor, cerca de 155 ms, e ela erra cerca de 3% quando us-east apaga, dentro do limite. Mas 14 pedidos confirmados se perdem: os commits dos últimos 50 ms do primário antigo, que nenhuma réplica tinha. O failover restaura a disponibilidade; ele não traz de volta dados que nunca foram copiados.

Um quórum precisa de três regiões. Com só duas, o primário e uma réplica, o quórum é essa única réplica. Quando qualquer uma das regiões apaga, a sobrevivente não tem ninguém para esperar, e todo commit trava até quem chamou desistir, ocupando slots do App Server enquanto isso: cerca de 46% de erros quando a região do primário é perdida e cerca de 65% quando é a da réplica.

## Os prós e contras

- **Latência de escrita em troca de durabilidade.** Todo pedido confirmado custa uma ida e volta entre regiões. É por isso que a meta de p95 aqui é 450 ms e não 100 ms.
- **Bancos de dados de consenso.** O CockroachDB e o Spanner já trazem isso: cada escrita espera a maioria das suas réplicas. O simulador modela isso como 70 ms a mais por escrita quando o cluster abrange regiões, mas só conta um commit como seguro quando o `sync` do card o faz esperar uma maioria. Três nós CockroachDB com `sync = quorum` passam em todos os testes, por cerca de US$ 1.946 por mês, logo abaixo do orçamento, com um p95 perto de 342 ms.
- **Onde fica o primário.** Escritas da própria região do primário são rápidas. Se a maioria dos pedidos vem de uma região, coloque o primário lá.

## O que o simulador deixa de fora

O simulador não deixa as escritas irem para um líder local em cada região (multi-primário, ou um banco de dados que coloca o líder de cada linha perto dos seus usuários), e não cobra dados enviados entre regiões. As respostas do DNS não ficam em cache quando ele roteia.

## Coisas para testar

- Volte `sync` para `none` nos três membros e rode "A região do primário apaga". Conte os pedidos perdidos.
- Apague ap-south e rode os dois testes ocultos.
- Mova o primário para eu-west e olhe o p95 em "Dia normal".
