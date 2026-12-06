## 1
Quase toda requisição é uma leitura, e a maioria dos leitores recebe exatamente a mesma página. Quantas dessas leituras precisam chegar ao seu banco de dados, ou mesmo aos seus App Servers?

## 2
As páginas anônimas são idênticas para todos, então um cache de borda pode respondê-las antes que cheguem a você. Leitores logados não podem usar uma página compartilhada, mas podem compartilhar o texto do artigo: guarde-o em um cache em memória na frente do banco de dados. Quando um editor salva, grave o texto novo também nesse cache, para que ninguém leia dele a cópia antiga. Réplicas de leitura também distribuiriam as leituras, mas uma réplica roda um pouco atrás do primário.

## 3
Ligue os leitores só a uma CDN CloudFront, depois a um AWS ALB, 2 App Servers Node.js, um Cache Redis e o PostgreSQL. Os App Servers leem através do cache (cache-aside) e gravam toda edição no banco de dados e depois no cache. Dê à CDN um TTL de 5 s, o limite do enunciado, e ligue "Agrupar misses (proteção contra stampede)"; os padrões bastam para todos os outros cards.
