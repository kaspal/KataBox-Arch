## 1

Na hora cheia, o relógio dispara em poucos segundos os lembretes de reunião de uma hora inteira. O broker consegue guardá-los. O que decide se o último deles ainda chega dentro de 30 s?

## 2

Um pool de Workers envia em um ritmo fixo: seus slots divididos pelo tempo que cada envio ocupa um slot (os 5 ms de preparação mais a resposta do provedor). Conte quantos lembretes a rajada deixa esperando e com que rapidez o pool precisa escoá-los para ficar dentro da janela. Depois confira o outro lado: um pool que envia mais rápido que as 6.000 chamadas por segundo do provedor é recusado, e cada recusa gasta uma das novas tentativas da mensagem.

## 3

Mantenha o Scheduler publicando em uma Queue RabbitMQ com os padrões, e dê a ela um cartão Celery Worker com 10 instâncias, concorrência de 32 e tempo de serviço de 5 ms. São 320 slots, cerca de 5.000 envios por segundo: rápido o bastante para esvaziar a rajada bem dentro de 30 s, e ainda abaixo do limite do provedor.
