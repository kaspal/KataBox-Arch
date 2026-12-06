## 1

Em um dia normal saem 60 e-mails por segundo, bem abaixo dos 100 do provedor. O que acontece com os cadastros em um segundo em que 120 pessoas se cadastram, e o provedor aceita só 100 delas?

## 2

O limite do provedor é um fato que você não pode mudar, mas o e-mail pode esperar um pouco. Entregue-o a uma fila, e o pico espera lá em vez de falhar. Depois olhe quem chama o provedor: os Workers enviam tão rápido quanto seus slots permitem. Se os slots deles conseguem enviar mais de 100 por segundo, as chamadas extras são recusadas, tentadas de novo algumas vezes, e abandonadas.

## 3

Ligue os App Servers a uma fila RabbitMQ, e faça Celery Mailers a consumirem e chamarem o provedor. Uma mensagem segura o slot de um Mailer por cerca de 0,4 s (o trabalho dele mais a resposta do provedor), então 32 slots enviam no máximo cerca de 84 por segundo: abaixo do limite, e acima dos 60 por segundo de um dia normal. 2 instâncias com concorrência de 16 dão isso. 2 App Servers Go atrás de um AWS ALB e um card PostgreSQL bastam para o resto.
