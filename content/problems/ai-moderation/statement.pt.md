# Moderação de publicações

## O produto

Você tem um app social. Antes de uma publicação nova entrar no ar, um classificador de moderação lê o texto dela e a rotula como aceitável ou como violando as regras. Uma publicação nunca é publicada sem verificação: se a verificação falha, o usuário vê um erro e precisa tentar de novo. Você mesmo hospeda o classificador no NVIDIA Triton, nas suas próprias GPUs. Na maioria dos dias o tráfego é estável, mas quando uma publicação viraliza, uma enxurrada de respostas e republicações chega em segundos.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 1.500 publicações/s |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 1% ou menos |
| Orçamento | US$ 5.000 por mês |

## O tráfego

- **Fazer uma publicação** (100%). A requisição pode passar por um Load Balancer, chega aos seus App Servers, e eles chamam o classificador antes de aceitar a publicação. O classificador recebe cerca de 40 tokens de texto (até cerca de 90) e devolve um rótulo. No Triton ele precisa de cerca de 13 ms para uma publicação típica, e cada instância de GPU trabalha em até 64 publicações ao mesmo tempo (os Slots de lote por GPU dela). Um App Server mantém o seu slot durante a chamada inteira.

O passo do modelo é obrigatório: uma publicação que não pode ser verificada não é publicada, e a requisição falha.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Uma publicação viraliza** e **Um servidor do modelo é perdido**. O seu design precisa passar nos três.
