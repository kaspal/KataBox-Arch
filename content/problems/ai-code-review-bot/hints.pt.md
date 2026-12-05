## 1

O serviço Git espera 10 segundos, e uma revisão leva cerca de 3. Hoje isso basta. O que acontece com o webhook quando o modelo leva 10 segundos, ou recusa chamadas por um minuto? Quem tenta de novo?

## 2

Conte tokens, não requisições. 3 revisões por segundo × cerca de 4.080 tokens dá cerca de 734.000 tokens por minuto: 61% do seu limite de tokens, enquanto você usa menos de 10% do limite de requisições. Se o provedor baixar esse limite, muitas chamadas são recusadas enquanto o corte durar. Responda ao webhook assim que ele estiver na fila com segurança, e deixe os Workers fazerem a revisão. As 3 novas tentativas padrão de uma fila se esgotam em cerca de 7 segundos; um corte que dura um minuto precisa de novas tentativas que durem mais.

## 3

Um AWS ALB na frente de 2 App Servers Go que publicam cada webhook em uma Queue Amazon SQS com Máximo de novas tentativas 10 e uma Dead-Letter Queue. 2 Celery Workers com 32 slots cada a consomem e chamam um cartão Claude API (Tipo de modelo Chat).
