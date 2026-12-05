## 1

Por que uma empresa tem uma página de status, afinal? Pense no momento em que ela mais importa. O que mais está quebrado nesse momento, e a sua página precisa de alguma dessas coisas?

## 2

Uma página de status não deve compartilhar nada com o produto sobre o qual informa. Guarde os dados dela em um armazenamento próprio, não no banco de dados do produto, e mantenha a enxurrada de visitantes longe dos seus servidores: 200 páginas que mudam a cada poucos segundos são fáceis de pôr em cache na borda.

## 3

Coloque uma CDN CloudFront com TTL de 30 s na frente de um Load Balancer NGINX e de um App Server Go próprio. Guarde as páginas e os resultados dos monitores no Object Storage S3, não no PostgreSQL. Ligue o Client só à CDN.
