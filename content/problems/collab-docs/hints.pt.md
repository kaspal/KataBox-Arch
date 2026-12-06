## 1

Duas pessoas estão digitando no mesmo documento, mas o load balancer as colocou em servidores de sincronização diferentes. Como uma edição que chega a um servidor alcança a pessoa conectada ao outro?

## 2

Deixe todo servidor de sincronização publicar suas edições em um único barramento compartilhado e assiná-lo, para que cada servidor ouça toda edição, não importa de onde ela veio. Depois garanta que nenhum card sozinho contenha todos os servidores de sincronização, e que o que sobrar de pé aguente a carga inteira, incluindo uma reunião que digita três vezes mais.

## 3

Coloque um Network Load Balancer na frente de dois cards App Server Go de 3 instâncias cada. Ligue os dois cards para publicar em um Redis Pub/Sub e consumir dele, e grave os snapshots no PostgreSQL. Um Redis Pub/Sub auto-hospedado não tem taxa por mensagem, então o custo mensal é principalmente os cards de sincronização e o banco de dados: verifique quanto cada um acrescenta antes de adicionar mais de qualquer coisa.
