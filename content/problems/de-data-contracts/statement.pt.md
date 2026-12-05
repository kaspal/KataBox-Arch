# Contratos de dados entre times

## O produto

Dois times compartilham um formato de mensagem. O time de Pedidos opera o Orders service: quando um cliente faz um pedido, ele publica um evento "pedido feito" em uma Queue e responde à loja web. O time de Faturamento opera os Invoice workers, que pegam cada evento da Queue e gravam a fatura do pedido no Billing database, e a Billing API, que mostra as faturas aos clientes.

Os dois times combinaram os campos do evento: o contrato de dados. O time de Pedidos faz deploy várias vezes por dia, normalmente como canário: o novo build vai primeiro para um quarto das instâncias do Orders service, e é revertido se algo parecer errado. No mês passado um canário renomeou um campo (`total` virou `amount`). O Orders service não viu nada de errado. Os Invoice workers não conseguiram ler os eventos novos, tentaram de novo e os moveram para a fila de mensagens mortas, e o time de Faturamento passou um dia encontrando e reprocessando esses eventos à mão.

Você projeta o caminho entre os dois times para que a próxima mudança incompatível não possa fazer isso de novo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 600 requisições/s: 300 pedidos e 300 consultas de fatura por segundo |
| Latência p95 (consultas de fatura, e pedidos até a conclusão) | 1.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos; 1% ou menos enquanto um canário publica um evento incompatível (disponibilidade de 99% ou mais) |
| Pedidos perdidos | 0 |
| Pedidos na fila de mensagens mortas | 0 |
| Orçamento | US$ 1.600 por mês |

## O tráfego

- **Fazer um pedido** (50%). A requisição da loja web pode passar por um Load Balancer e chega ao Orders service (cards App Server). Ele publica o evento em uma Queue e responde. Um Invoice worker (um card Worker) pega o evento e grava a fatura no Billing database (um SQL Database). Esta latência é medida até a conclusão: do pedido até a fatura dele estar gravada. Há 5.000.000 de chaves de pedido, mais ou menos igualmente prováveis.
- **Abrir uma fatura** (50%). A requisição pode passar por um Load Balancer e chega à Billing API (cards Microservice), que lê a fatura do Billing database. Faturas recentes são abertas com mais frequência (uma popularidade Zipf de 0,8).

Gravar uma fatura leva a um Invoice worker cerca de 100 ms na mediana, mais a escrita no banco de dados.

Quando um consumidor não consegue ler uma mensagem, a Queue a reentrega, até o seu **Máximo de novas tentativas** (3 por padrão). Depois disso ela vai para uma Dead-Letter Queue, se houver uma ligada a partir da Queue com uma aresta Publish, e senão ela se perde. Um pedido na fila de mensagens mortas não está perdido, mas também não foi faturado: alguém precisa encontrá-lo, corrigi-lo e reprocessá-lo. Cada entrega de uma mensagem ilegível custa ao worker o tempo de serviço inteiro.

Uma Queue pode **Validar esquemas ao publicar (registro de esquemas)**: cada mensagem é verificada contra o contrato quando é publicada, e uma que não bate é recusada na hora. A recusa é um erro para a requisição que a publicou, então o Orders service vê o próprio deploy ruim imediatamente.

A loja web é um card Client. A configuração **Novas tentativas** dele faz com que tente de novo uma requisição com falha depois do seu Backoff entre tentativas (100 ms, dobrando a cada tentativa); uma nova tentativa é uma requisição nova, então pode chegar a uma instância do Orders service no build antigo.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas o nome dele: **O canário do time de Pedidos renomeia um campo em um quarto das mensagens por 30 s**. Ele dura 90 s. Seu design precisa passar nos dois.
