## 1

Fazer um pedido tem duas metades: guardá-lo e cobrar o cartão. Por qual metade o comprador realmente precisa esperar, e o que acontece com os seus App Servers enquanto o provedor de pagamentos demora?

## 2

Guarde o pedido e reserve o estoque, depois entregue a cobrança a uma fila e responda ao comprador. Workers atrás da fila chamam o provedor de pagamentos, então um provedor lento enche a fila em vez das vagas dos App Servers, e a navegação continua funcionando. Mantenha também o cache na frente das leituras de produtos.

## 3

Conecte a Shop API a uma Queue SQS com o máximo de novas tentativas aumentado para cerca de 8 e uma Fila de mensagens mortas atrás dela, e deixe workers Celery com concorrência alta, por volta de 64, consumirem-na: cobrar é esperar pela rede. Conte as vagas de worker como pedidos por segundo vezes os segundos que uma cobrança leva, e deixe folga para a cauda lenta. Com a cobrança fora do caminho da requisição, algumas instâncias Go bastam.
