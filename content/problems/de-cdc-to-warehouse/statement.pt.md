# Pedidos para o data warehouse

## O produto

Você administra uma loja online. Cada pedido vive em um banco de dados PostgreSQL: feito, pago, embalado, enviado, devolvido. Os analistas querem os mesmos pedidos no data warehouse, o Snowflake, para que os dashboards mostrem as vendas de hoje e não as de ontem. O banco de dados da própria loja não pode ficar mais lento por causa deles, e nenhuma alteração pode se perder no caminho.

Os analistas aceitam um warehouse alguns minutos atrasado, cerca de 5 minutos. Os testes do simulador duram de 60 a 90 segundos e seus percentis vão só até cerca de um minuto, então o problema está em escala reduzida: aqui uma alteração precisa chegar ao warehouse **em até 15 s** após o seu commit, e a venda relâmpago e a lentidão duram 30 s em vez da meia hora que durariam na vida real.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 12 alterações de pedido/s |
| Atualidade (p95, do commit até o warehouse ter a alteração) | 15 s ou menos (5 minutos na vida real, em escala reduzida) |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Alterações perdidas | 0 |
| Orçamento | US$ 7.900 por mês |

## O tráfego

- **Alterar um pedido** (100%). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles gravam a alteração no SQL Database. Depois, a captura de dados de alteração (CDC) assume: o banco de dados publica cada alteração confirmada em um Stream, um consumidor (um Stream Processor ou um Worker) a pega do Stream e a grava no Data Warehouse. Há 1.000.000 de pedidos, cada um com mais ou menos a mesma chance de mudar.

A latência é medida até a conclusão: do momento em que o usuário altera o pedido até o warehouse ter a alteração. A resposta ao próprio usuário sai no commit, então a loja nunca espera pelo warehouse.

No simulador, a captura de dados de alteração é uma aresta Publish do SQL Database direto para o Stream. Ela representa um conector como o Debezium lendo o write-ahead log do PostgreSQL; você não adiciona um card Data Connector separado para isso. Se o Stream não puder receber uma alteração, ela espera no log do banco de dados (seu "Buffer de CDC", 300 s por padrão) em vez de se perder.

O warehouse grava cada alteração separadamente, e uma escrita leva cerca de 300 ms na mediana, com uma cauda lenta. O consumidor mantém seu slot ocupado durante toda a escrita.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas seus nomes: **Uma venda relâmpago: 3 vezes as alterações durante 30 s** e **O warehouse fica lento: cada escrita leva 1,5 s a mais durante 30 s**. Seu design precisa passar nos três.
