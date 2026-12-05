# Solução comentada

## Para onde vai a carga

Antes da venda, 2.000 requisições/s se dividem em cerca de 1.800 visualizações de página e 200 compras. O problema começa quando a venda abre: o tráfego salta 25 vezes por 10 segundos, para cerca de 50.000 requisições por segundo. Cerca de 45.000 delas são pessoas recarregando a página do evento, e há só 200 páginas, então uma CDN consegue responder a quase todas. As outras 5.000 por segundo são pedidos, mais do que o provedor de pagamentos aceita. Eles não podem ser todos cobrados na hora, e não precisam ser. Precisam ser guardados e cobrados em ordem.

## O design de referência

O Client fala com uma CDN com TTL de 60 segundos. As falhas de cache das páginas vão para o Object Storage (S3). A CDN encaminha o checkout a um Application Load Balancer na frente de 4 servidores de Checkout API em Go. Cada servidor coloca o pedido em uma Queue SQS com profundidade máxima de 1.000.000 e responde ao comprador. Payment Workers, 8 instâncias com 64 slots cada, pegam os pedidos da Queue, cobram no provedor e gravam o ingresso no PostgreSQL.

Isso custa cerca de US$ 7.427 por mês. O p95 fica perto de 34 ms durante a abertura, porque a resposta ao comprador só espera a Queue. Quando o provedor de pagamentos fica lento, somando 3 segundos a cada cobrança por 30 segundos, os Workers esvaziam a fila mais devagar e a Queue fica mais longa. Nenhum comprador espera, e nenhum pedido se perde.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um Load Balancer na frente de 4 servidores de loja em Go que servem eles mesmos as páginas dos eventos e também recebem o checkout, alimentando uma Queue RabbitMQ com profundidade máxima de 5.000 e os mesmos Payment Workers. Antes da venda, ela passa com um p95 perto de 18 ms. Quando a venda abre, toda visualização de página cai nesses 4 servidores. Eles ficam sem slots, as requisições ficam na fila umas atrás das outras, e cerca de 17% das requisições falham. As visualizações de página afogam as compras com as quais dividem os servidores.

## Coisas para testar

- Mantenha a CDN, mas reduza a profundidade máxima da Queue para 5.000. Rode a abertura e conte os pedidos perdidos.
- Remova a CDN e adicione servidores de loja até a abertura passar. Compare o custo.
- Reduza os Payment Workers para 2 instâncias e rode o provedor lento. Quanto tempo a fila acumulada leva para esvaziar?
