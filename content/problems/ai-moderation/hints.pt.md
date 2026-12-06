## 1

Em um dia normal, uma GPU parece quase ociosa. Em quantas publicações o classificador trabalha ao mesmo tempo no pico normal, e em quantas quando uma publicação viral traz cinco vezes o tráfego? E se esse servidor de GPU parar, o que verifica a próxima publicação?

## 2

Publicações em andamento = publicações por segundo × tempo por publicação. Com 1.500 publicações por segundo e cerca de 13 ms cada, são cerca de 20 ao mesmo tempo; cinco vezes o tráfego dá cerca de 98, mais do que os 64 Slots de lote de uma instância de GPU. Dimensione a camada do modelo para o pico repentino, não para a média. E coloque o classificador em dois servidores de modelo separados, cada um capaz de levar a carga inteira, para que perder um custe um instante, não o produto.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go. Ligue-os a dois cards Model Inference NVIDIA Triton, cada um com 2 Instâncias e Tipo de modelo em Classificador. Os App Servers distribuem as chamadas entre os dois, e qualquer um deles sozinho consegue levar o pico viral.
