## 1

60.000 conexões cabem em uma instância de gateway. Então qual é o trabalho real dos gateways: manter conexões ou enviar atualizações? E o que acontece com esse trabalho quando mais pessoas entram no mesmo quadro?

## 2

Cada atualização vai para todos os outros no quadro. Com n pessoas em um quadro, cada pessoa recebe n − 1 atualizações por segundo, e o quadro como um todo custa n × (n − 1) mensagens por segundo. Um workshop que coloca 13 pessoas em um quadro em vez de 4 faz cada conexão receber 12 atualizações por segundo em vez de 3: quatro vezes as mensagens, com o mesmo número de pessoas. Dimensione a taxa de mensagens dos gateways para isso, com folga.

## 3

Coloque 3 cards de gateway Socket.IO de 7 instâncias atrás de um AWS NLB: 21 instâncias enviam até 1.050.000 mensagens por segundo. Envie as requisições pelo mesmo Load Balancer a um Board service Go, que salva os traços no PostgreSQL e os publica em um Pub/Sub Redis, consumido por um serviço de relay Go.
