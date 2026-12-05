# Streaming de vídeo

## O produto

Você opera um serviço de vídeo. Os espectadores apertam o play e o player busca o vídeo em segmentos curtos, de poucos segundos cada, um depois do outro. Se um segmento chega atrasado, a imagem congela e o espectador percebe na hora. Um punhado de séries é assistido muito mais do que o resto. Do outro lado, criadores enviam vídeos novos, que precisam ser convertidos em várias versões (tamanhos e bitrates) antes que alguém possa assisti-los. Os envios são raros perto das reproduções, mas cada um é um trabalho pesado.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 4.000 requisições/s |
| Reproduções de segmentos | 99% das requisições |
| Latência p95 | 80 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 22.000 por mês |

## O tráfego

- **Reproduzir um segmento de vídeo** (99%). A requisição pode passar por um componente de borda, como uma CDN, e depois é atendida por uma origem: um App Server ou Object Storage. Há 500.000 segmentos, a popularidade deles segue uma curva Zipf 1,1, e todo segmento pode ir para cache.
- **Enviar um vídeo** (1%). A requisição pode passar por um componente de borda e depois chega à Upload API em um App Server. A Upload API guarda o vídeo e depois o publica em uma Queue. Os Transcoder Workers o pegam dali, gastam cerca de 400 ms nele e gravam as versões.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, e você vê apenas os nomes deles: **A estreia de uma temporada** e **Todos enviam ao mesmo tempo**. Seu design precisa passar nos três.
