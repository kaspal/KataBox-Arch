## 1

Toda transferência cai em um banco de dados antes de qualquer outra coisa acontecer. O que o app responde enquanto esse banco está fora, e existe algo que poderia ocupar o lugar dele?

## 2

Dê ao livro-razão uma cópia que possa ser promovida quando o primário morrer. Depois pense nos saldos: eles vêm do stream de mudanças do livro-razão, então qualquer cópia que seja o primário precisa conseguir publicar nesse stream.

## 3

Ligue um segundo PostgreSQL ao livro-razão com uma conexão Replicar, e dê aos dois uma conexão de change data capture para o mesmo stream Kafka, para que a réplica promovida continue publicando. Aumente o stream bem acima das 6 partições padrão, para cerca de 32, e deixe alguns projetores Celery com tempo de serviço curto gravarem os saldos no DynamoDB.
