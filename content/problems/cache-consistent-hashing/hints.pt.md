## 1

Com hash módulo nós, uma chave fica no nó `hash(key) mod 8`. Descubra o que acontece com esse número para a maioria das chaves quando 8 vira 9. Para onde vão todas essas leituras na próxima requisição?

## 2

Quando um nó entra ou sai, as chaves que caem em outro nó têm uma falha de cache cada uma e vão para o banco de dados. Com hash módulo nós, são cerca de 8 chaves em 9; com um anel de hash, só as chaves da fatia do próprio nó, cerca de 1 em 9. Dimensione o banco de dados para a parte do anel, não para um esvaziamento completo.

## 3

Defina a distribuição das chaves do Cache Redis como hashing consistente (anel), com 16 GB de memória e um TTL de 3.600 s, atrás de 6 App Servers Go e um AWS ALB. Atrás do cache, um primário PostgreSQL com uma réplica (conexão Replicar) recebe as falhas de cache e as atualizações; a réplica atende leituras enquanto um nó que volta move as chaves pela segunda vez.
