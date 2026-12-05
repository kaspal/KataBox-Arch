## 1

Quando um evento quebra o contrato, quem fica sabendo, e quando? Com uma Queue simples, o Orders service recebe a confirmação e segue em frente; os Invoice workers falham no evento mais três vezes, e então ele fica esperando na fila de mensagens mortas. Quantos pedidos são isso em 30 s, a 300 por segundo, com um quarto deles quebrados?

## 2

Verifique o contrato ao publicar: ligue a validação de esquemas da Queue, para que um evento quebrado seja recusado enquanto a requisição do pedido ainda espera a resposta. Nada ilegível chega ao time de Faturamento. Mas um pedido recusado é um erro, e um quarto de 30 s de pedidos são cerca de 4% do teste. Uma tentativa que cai em uma instância do Orders service ainda no build antigo passaria.

## 3

Ligue a loja web, através de um AWS ALB, a 2 App Servers Go (o Orders service) e 2 Generic Microservices (a Billing API). O Orders service publica em uma Queue RabbitMQ com "Validar esquemas ao publicar" ligado e uma Dead-Letter Queue ligada, consumida por 8 Invoice workers Celery que gravam em um Billing database PostgreSQL. Defina as Novas tentativas da loja web em 2.
