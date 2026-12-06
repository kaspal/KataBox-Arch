## 1

Para onde vão 95% do tráfego, e cada clique precisa mesmo chegar ao banco de dados?

## 2

Coloque um cache na frente do banco de dados (cache-aside) para que os links populares quase nunca o toquem. Depois pergunte a si mesmo o que acontece com as criações e as leituras quando seu único banco de dados para.

## 3

Adicione um Cache Redis de alguns GB (8 GB comportam cerca de 8 milhões de entradas de 1 KB) e uma réplica do PostgreSQL ligada ao principal por uma aresta Replicate, com um tempo de failover curto. Dê à camada de aplicação bastante folga acima do pico, não só o suficiente para um dia normal.
