## 1

Quando alguém abre o seu feed, onde ele já deveria estar esperando, para que a requisição não tenha mais nada a montar?

## 2

Use fan-out na escrita: quando um post é publicado, copie-o antecipadamente para o feed de cada seguidor. Faça essa cópia em Workers, fora do caminho da requisição, e mantenha os feeds prontos em um cache para que as leituras raramente cheguem ao banco de dados.

## 3

Publique os posts em um Stream com muitas partições, e deixe alguns Workers de fan-out consumirem dele e gravarem em um grande Cache Redis de feeds (16 GB é confortável). Leia os feeds com cache-aside desse Cache, dê uma réplica ao PostgreSQL e deixe aos App Servers uma folga bem acima de um dia normal.
