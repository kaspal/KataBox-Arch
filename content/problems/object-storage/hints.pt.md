## 1

Toda requisição toca no índice de chaves, e toda escrita toca nele duas vezes. Quando um cliente multiplica as escritas, qual cartão precisa receber cada uma delas?

## 2

Réplicas de leitura não ajudam: as escritas no índice vão todas para um único primário. O índice precisa dividir as escritas entre muitas máquinas. Faça o hash da chave completa do objeto (bucket mais nome), para que até os objetos de um único bucket caiam em todas as partições. Mantenha folga, porque os objetos mais movimentados ainda se amontoam na partição que os guarda.

## 3

Mantenha o AWS ALB, 20 instâncias Go de front-end e dois cartões de nós de dados MinIO, e coloque o índice de chaves no Cassandra com 6 partições.
