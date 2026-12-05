## 1

O que acontece com a fila, e com a espera de todo mundo, quando as submissões chegam mais rápido do que os juízes conseguem terminá-las?

## 2

Deixe o pool de juízes crescer com a carga em vez de dimensioná-lo para uma tarde tranquila. Uma fila profunda mantém as submissões seguras; juízes suficientes mantêm a espera curta.

## 3

Coloque os Judge Workers dentro de um grupo Autoscaling cujo máximo seja várias vezes o tamanho normal, com uma utilização-meta moderada e um atraso para escalar curto. Mantenha uma Queue SQS com uma profundidade máxima muito grande na frente deles, e alguns servidores da Submit API atrás do Load Balancer.
