## 1

Conte o que duas GPUs conseguem produzir. Um lote cheio de 64 escreve cada imagem a 40 tokens por segundo, então uma GPU produz no máximo 64 × 40 ÷ 400 = 6,4 imagens por segundo. Quantas imagens por segundo chegam em uma corrida do plano gratuito? Onde as excedentes esperam, e quem espera atrás delas?

## 2

Você não tem como pagar GPUs suficientes para a corrida, e não precisa delas: os usuários gratuitos aceitam esperar. O que você precisa é que um job pago nunca espere atrás de um gratuito. Uma fila que entrega primeiro os jobs não marcados como volume faz isso, mas só se os jobs esperarem na fila. Se os Workers pegarem mais jobs do que as GPUs têm slots, os jobs excedentes esperam na GPU em ordem de chegada, onde nenhuma prioridade se aplica.

## 3

Um App Server Go publica em uma Queue RabbitMQ com "Ao vivo antes do volume (prioridade)" ligado. Workers Celery (2 instâncias, Concorrência por instância 64: 128 slots) chamam um cartão NVIDIA Triton com 2 Instâncias, Slots de lote por GPU 64 (128 slots) e Tipo de modelo "Chat (geração de texto)".
