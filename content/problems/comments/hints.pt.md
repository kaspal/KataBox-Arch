## 1

Cada thread é uma chave. Onde essa chave vive no seu armazenamento de dados, e o que acontece com esse lugar quando todo mundo quer a mesma thread ao mesmo tempo?

## 2

Um armazenamento particionado escolhe a partição pela chave, então todas as leituras de uma thread caem em uma partição. Mais partições tiram outras threads dessa partição, mas nunca dividem uma thread, e cada uma aumenta a conta. Algo que responde a uma chave popular da memória, antes do armazenamento, tira essa carga da partição. Garanta que o armazenamento ainda aguenta as falhas de cache se essa cópia um dia for perdida.

## 3

Coloque um Cache Redis de cerca de 4 GB com TTL de 300 s entre App Servers Go e o Cassandra, e conecte os App Servers aos dois. Com o cache na frente, uma partição de Cassandra basta para as falhas de cache e os comentários. 4 instâncias de App Server Go atrás de um AWS ALB carregam 6.000 requisições por segundo com folga para um pico.
