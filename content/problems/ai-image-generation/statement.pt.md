# Fila de geração de imagens

## O produto

Seu app transforma um prompt escrito em uma imagem. Ele roda o próprio modelo de imagem em duas GPUs alugadas por mês. Há dois planos. Os usuários pagantes acompanham uma barra de progresso até a imagem aparecer, e pagam para que ela apareça rápido. Os usuários gratuitos enviam um prompt e encontram a imagem na galeria mais tarde; em uma noite movimentada isso pode levar minutos, e eles aceitam. As imagens gratuitas são a maior parte do tráfego, e chegam em ondas: quando um post sobre o app se espalha, os cadastros gratuitos chegam aos montes.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 8 imagens/s |
| Latência p95 (imagens pagas, do envio até a imagem ficar pronta) | 20 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 2.500 por mês |

## O tráfego

- **Gerar uma imagem (plano pago)** (50%). A requisição pode passar por um cartão de borda, chega aos seus App Servers, e eles publicam um job em uma Queue. Um Worker pega o job e chama um cartão Model Inference. É medida do envio até a imagem ficar pronta.
- **Gerar uma imagem (plano gratuito)** (50%). A mesma rota. Um job gratuito é marcado como trabalho em volume, e é medido só pela resposta ao envio: ninguém fica olhando, então o limite de p95 é decidido pelas imagens pagas.

## Suas GPUs

O modelo de imagem escreve uma imagem como cerca de 400 tokens de imagem (480 no p95), um após o outro, depois de ler um prompt de cerca de 80 tokens. Use um cartão Model Inference **NVIDIA Triton** e defina o Tipo de modelo como "Chat (geração de texto)", o modo do cartão para modelos que escrevem a saída token a token. Mantenha as velocidades do cartão: uma imagem sozinha é escrita a 80 tokens por segundo, cerca de 5 s.

O Triton faz lotes: uma GPU trabalha em até **Slots de lote por GPU** imagens ao mesmo tempo (64 neste cartão, o máximo que seu modelo cabe na memória), e cada imagem no lote deixa as outras mais lentas. Com um lote cheio, cada imagem é escrita na metade da velocidade. Um job que encontra todos os slots ocupados espera. As **Instâncias** do cartão são suas GPUs, e cada uma custa US$ 734 por mês.

Um Worker mantém seu slot durante toda a chamada ao modelo. Uma Queue entrega os jobs em ordem de chegada, a menos que a configuração "Ao vivo antes do volume (prioridade)" esteja ligada: então todo job não marcado como volume é entregue antes de qualquer job em volume.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma corrida do plano gratuito: cinco vezes as imagens gratuitas** e **Uma promoção do plano pago: o dobro das imagens pagas**. Seu design precisa passar nos três.
