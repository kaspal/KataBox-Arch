# Proxy de uma API de clima

## O produto

Você opera um app de clima. Toda vez que alguém o abre, o app pede ao seu backend a previsão da cidade da pessoa. Você não faz previsões: você as compra de um provedor de clima externo, que cobra por chamada e só deixa você fazer poucas chamadas por segundo. Uma previsão muda devagar, então uma cópia de alguns minutos atrás serve. O que incomoda os seus usuários é uma tela de erro, então o app deveria continuar mostrando uma previsão mesmo quando o provedor tem um dia ruim.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20.000 requisições/s |
| Latência p95 | 100 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 970 por mês |

## O tráfego

- **Pedir a previsão de uma cidade** (100%). A requisição pode passar por um Load Balancer, chega aos seus App Servers, e eles leem a previsão de um cache (cache-aside). Em uma falha de cache, o App Server chama o provedor de clima e coloca a resposta no cache. Há 40.000 cidades, e algumas grandes recebem a maior parte das requisições (uma popularidade Zipf de 1,0).

O provedor de clima responde em cerca de 150 ms na mediana, com uma cauda lenta que chega a 600 ms no p99. Ele aceita no máximo 200 chamadas por segundo suas. Chamadas acima do limite são recusadas (um HTTP 429) e contam como requisições com falha. Um App Server mantém o seu slot durante a chamada inteira.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O provedor de clima cai por 40 s** e **Um nó de cache reinicia**. Seu design precisa passar nos três.
