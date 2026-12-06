## 1

De 200.000 prefixos, quantos diferentes as pessoas realmente digitam na maior parte do tempo, e em que lugar do índice eles caem?

## 2

Faça cache das respostas dos prefixos populares na frente do índice. Adicionar shards espalha prefixos diferentes, mas um prefixo quente sempre cai no mesmo shard.

## 3

Coloque um Redis Cache com TTL de cerca de uma hora entre os App Servers e o Search index, e mantenha o índice atrás dele com alguns shards. Um punhado de App Servers basta quando a maioria das teclas termina no cache.
