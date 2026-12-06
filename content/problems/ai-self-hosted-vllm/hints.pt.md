## 1

Contar slots não é contar capacidade. Uma GPU com 64 slots segura 64 respostas ao mesmo tempo, mas quantos tokens por segundo ela escreve quando os 64 estão ocupados? Compare isso com os tokens por segundo de que o seu pico precisa, com o dobro do tráfego e com um card a menos.

## 2

Um lote cheio escreve cada resposta a 40 tokens por segundo, então uma GPU escreve no máximo 64 × 40 = 2.560 tokens por segundo. O dobro do tráfego pede 40 × 250 = 10.000 tokens por segundo, e mais do que isso, porque as respostas longas puxam a média para cima. Quatro GPUs teriam de rodar quase cheias, e uma GPU quase cheia coloca mensagens novas na fila, então o tempo até o primeiro token delas sobe em segundos. Planeje GPUs entre metade e dois terços ocupadas no pior momento. E distribua-as em vários cards do mesmo tamanho: quando um card cai, os outros precisam carregar o pico normal.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go. Ligue-os a três cards vLLM on GPU, cada um com 2 Instâncias e Slots de lote por GPU em 64. No Web client, defina o Timeout em 30.000 ms, as Novas tentativas em 2, o Backoff entre tentativas em 200 ms e o Jitter do backoff em Completo (espera aleatória).
