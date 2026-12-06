## 1

O livro-razão está seguro. Acompanhe uma corrida que o processador tratou alguns segundos antes de cair: depois do reinício, o que ele faz de novo com essa corrida, e o que cada uma das duas tabelas vê?

## 2

Um reinício repete nos dois destinos todas as corridas desde o último checkpoint. O livro-razão descarta a repetição porque tem o id da corrida como chave; o saldo soma os ganhos de novo. Um checkpoint mais curto só faz menos motoristas receberem a mais, nunca nenhum. O saldo precisa lembrar quais corridas já aplicou. Depois, a capacidade: 200 corridas por segundo a cerca de 15 por slot dão cerca de 14 slots ocupados, o dobro na sexta à noite, e uma queda deixa uma fila acumulada por cima; e as partições de um consumidor morto esperam o Timeout de sessão.

## 3

Mantenha o ALB e 2 App Servers Go. Use um Stream Apache Kafka com 48 partições e um Timeout de sessão de 10 s, e um Stream Processor Apache Flink com 12 instâncias (48 slots) e um Intervalo de checkpoint de 10 s. Ligue "Escritas idempotentes (dedup)" nos saldos PostgreSQL além do livro-razão Iceberg.
