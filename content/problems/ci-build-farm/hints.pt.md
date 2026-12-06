## 1

Conte slots de runner, não builds. Quantos builds estão rodando ao mesmo tempo em uma tarde normal, e quantos às 10 da manhã, quando chegam cinco vezes mais? Um pool dimensionado para a tarde não tem onde colocar a diferença, a não ser na fila.

## 2

Duas coisas, e você precisa das duas. O pool precisa crescer para a manhã e encolher de novo depois, e é para isso que serve um grupo de Autoscaling. E mesmo um pool crescido não consegue compilar todas as pull requests de uma vez dentro do orçamento, então decida quem espera: os builds da branch principal nunca devem ficar atrás de uma pilha de pull requests.

## 3

Mantenha o host Git, uma Go CI API e uma Queue RabbitMQ, e ligue "Ao vivo antes do volume (prioridade)" na Queue. Coloque os runners (um Celery Worker, 12 instâncias, concorrência 4, tempo de serviço de 5.000 ms) em um AWS Auto Scaling group com mínimo de 8, máximo de 20, a meta padrão de 60% e um atraso para escalar de 5 s.
