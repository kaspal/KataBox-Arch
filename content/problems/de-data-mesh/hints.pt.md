## 1

Em um único warehouse compartilhado, os dashboards de todos os domínios vivem e morrem juntos. Se ele fica fora por 30 s de um teste de 120 s, que parcela de todas as requisições falha? E quando uma análise de 10 GB cai nele, quanto tempo cada consulta pequena atrás dela espera?

## 2

Dê a cada domínio a sua própria plataforma: o seu serviço publica no seu próprio Stream, o seu próprio conector carrega o seu próprio warehouse, e os seus dashboards consultam só esse warehouse. Assim uma queda derruba os dashboards de um domínio (cerca de um quarto das requisições, por 30 s: cerca de 6% do teste), e as varreduras de fechamento do mês de Marketing só esperam umas pelas outras. Um warehouse compartilhado de reserva também sobrevive à queda, mas no fechamento do mês as análises caem em todos os warehouses do grupo.

## 3

Para cada domínio, conecte o seu serviço a um Stream Apache Kafka (6 partições, o padrão), consumido pelo Kafka Connect com concorrência de 8, que carrega um warehouse Snowflake com 1 instância; o serviço consulta o mesmo warehouse. Pedidos usa 2 App Servers Go, Marketing 2 Generic Microservices, Logística AWS Lambda, todos atrás de um AWS ALB. Coloque o Timeout dos clientes em 60.000 ms.
