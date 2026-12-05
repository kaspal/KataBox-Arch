## 1

Na abertura do pregão, as ordens chegam várias vezes mais rápido do que durante a sessão, e um matcher pode cair a qualquer momento. O que limita quantas ordens a sua bolsa casa ao mesmo tempo, e o que continua casando quando um matcher morre?

## 2

Um stream entrega uma mensagem por partição de cada vez, então o número de partições limita quantas ordens estão sendo casadas ao mesmo tempo; dimensione-o, e o Order gateway, para quatro vezes o fluxo normal. Depois divida os matchers em mais de um cartão. Se um cartão segura todos os matchers, uma única queda para todo o casamento.

## 3

Use 6 instâncias Go do gateway atrás de um Network Load Balancer, um stream Kafka com 128 partições e dois cartões de matchers Celery com 12 instâncias cada: qualquer um dos cartões sozinho carrega uma sessão normal três vezes. Os matchers escrevem em um livro de ofertas Redis com um TTL longo.
