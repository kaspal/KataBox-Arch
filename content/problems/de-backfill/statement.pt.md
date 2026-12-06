# Backfill ao lado do stream ao vivo

## O produto

Você opera o pipeline de eventos de uma empresa de analytics de produto. Os apps enviam os cliques e as visualizações de página dos usuários para a sua API de ingestão, que os agrupa em lotes de 500 eventos e publica cada lote em um Stream. Um Stream Processor lê os lotes e carrega cada um em um Data Warehouse, onde os dashboards dos clientes os leem. Os clientes esperam que um clique apareça no dashboard em segundos.

Esta semana o time encontrou um bug que tirou um campo de três meses de eventos, então o histórico corrigido precisa ser carregado de novo. O backfill lê os eventos antigos do arquivo e os envia pela mesma API de ingestão, Stream, Stream Processor e warehouse que os eventos ao vivo: um pipeline, um conjunto de tabelas. Ele tem o ritmo ajustado para usar o espaço que o tráfego ao vivo deixa. Ninguém está olhando o backfill; ele só precisa ser aceito e carregado em algum momento, sem perder um lote.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 40 lotes/s (24 ao vivo, 16 de backfill) |
| Latência p95 (veja abaixo) | 10 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Lotes perdidos | nenhum |
| Orçamento | US$ 7.500 por mês |

## O tráfego

- **Carregar um lote de eventos ao vivo** (60%). A requisição pode passar por um Load Balancer e chega aos seus App Servers (a API de ingestão), que publicam o lote no Stream; o consumidor do Stream o carrega no Data Warehouse. Um lote ao vivo é medido pela **conclusão**: do momento em que a API o recebe até ele estar carregado no warehouse. É isso que define quão atualizados estão os dashboards.
- **Carregar um lote de eventos históricos (backfill)** (40%). A mesma rota. Um lote de backfill é medido pela **resposta**: do momento em que a API o recebe até o Stream guardá-lo e a API responder. Uma vez no Stream, o backfill pode esperar.

Então a meta de p95 vale para a conclusão dos lotes ao vivo e para a confirmação dos lotes de backfill.

Um Data Warehouse é feito para leituras grandes, não para escritas pequenas: carregar um lote ocupa um slot do warehouse por cerca de 300 ms (mais na cauda), e um warehouse Snowflake tem 8 slots por instância. O Stream Processor mantém seu slot enquanto a carga roda, e o Stream entrega um lote por partição de cada vez.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma hora de pico normal, com o backfill no ritmo dele**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **O backfill roda a 5 vezes o ritmo, no pico** e **Uma rajada ao vivo: 2,5 vezes os eventos ao vivo**. O backfill inteiro leva dias; um teste vê um minuto dele. Seu design precisa passar nos três.
