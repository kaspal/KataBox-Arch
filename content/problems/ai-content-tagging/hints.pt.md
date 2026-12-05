## 1

Quem está esperando pelas etiquetas? O usuário espera a foto ser guardada, não os rótulos. Se os uploads triplicarem por um tempo, qual card fica sem espaço primeiro, e o que acontece com um upload que está esperando por ele?

## 2

Fotos em andamento na GPU = fotos por segundo × tempo por foto. A 250 por segundo e cerca de 130 ms cada, são cerca de 33 dos 64 Slots de lote. Três vezes o tráfego precisa de cerca de 100, então por um tempo a GPU não dá conta. Se o App Server chama o classificador sozinho, todo upload espera por um slot de GPU, e os slots do próprio App Server também enchem. Coloque um broker entre o upload e a etiquetagem: o pico então espera no broker, e a GPU o processa depois.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go que gravam a foto no Amazon S3 e a publicam em uma Queue RabbitMQ. 2 Celery Workers com 64 slots cada a consomem, chamam um card NVIDIA Triton (1 instância, Tipo de modelo Classificador) e gravam as etiquetas no DynamoDB. A GPU continua dimensionada para um dia comum.
