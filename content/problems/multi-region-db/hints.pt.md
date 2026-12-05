## 1

Se o banco de dados inteiro vive em uma região, o que sobra quando essa região apaga? E se ele tem cópias em outros lugares, elas receberam os pedidos confirmados nos últimos 50 ms?

## 2

Dê a cada região um membro do banco de dados, para que uma região possa ser perdida e as leituras continuem locais. Depois faça cada commit esperar até que outra região o tenha. Verifique o que acontece com os commits quando a única região que eles poderiam esperar é a que apagou.

## 3

Coloque o Route 53 na frente de três regiões, cada uma com um AWS ALB, um App Server Go com 2 instâncias e um membro PostgreSQL: o primário em uma, réplicas nas outras duas, conectadas com arestas Replicate. Coloque `sync` em `quorum` nos três. Um commit então espera outra região, cerca de 140 ms a mais, e qualquer região pode ser perdida sem perder um pedido confirmado.
