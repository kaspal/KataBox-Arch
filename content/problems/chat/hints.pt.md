## 1

Suponha que você tenha um único gateway e ele desapareça. O que acontece com cada conversa aberta nele, e com cada mensagem enviada depois disso?

## 2

Rode vários gateways atrás de um load balancer e conecte-os com pub/sub. Quando todos os gateways assinam o mesmo bus, qualquer gateway pode entregar uma mensagem, não importa em qual gateway ela chegou.

## 3

Coloque pelo menos dois cartões de gateway atrás de um Network Load Balancer que transporte WebSockets. Faça cada cartão publicar e consumir de um único bus Pub/Sub, e dê a eles instâncias suficientes para uma noite bem mais movimentada que o normal. Mais instâncias dentro de um cartão não ajudam se o cartão inteiro parar.
