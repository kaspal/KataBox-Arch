## 1

Com que frequência o seu rastreador busca uma página que já tem, e quanto custa cada uma dessas buscas?

## 2

Elimine duplicatas antes do passo caro. Uma consulta rápida que diz "já vista" é muito mais barata que uma ida à web, e economiza uma thread do Worker e parte do limite de taxa da web.

## 3

Coloque um Cache Redis de URLs já vistas entre o Worker e a web, consultado antes de cada busca, com um TTL longo, como um dia. Dê aos Workers threads suficientes no total para continuarem andando quando as páginas levam segundos em vez de milissegundos.
