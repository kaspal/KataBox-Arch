# Pontuação de fraude em pagamentos

## O produto

Você cuida da verificação de fraude de uma rede de pagamentos. Servidores parceiros, os sistemas de checkout de lojas e bancos, pedem que você pontue cada pagamento com cartão antes de aprová-lo, e também lhe enviam um stream de eventos de cartão. Um modelo de fraude olha as características recentes do cartão e devolve uma pontuação. A verificação fica no meio do checkout, então precisa ser rápida: um cliente esperando no caixa não quer saber por que a resposta está atrasada. Se o modelo não consegue responder a tempo, um conjunto simples de regras decide no lugar dele.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s |
| Latência p95 | 60 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 0,5% ou menos |
| Orçamento | US$ 3.900 por mês |

## O tráfego

Toda requisição vem de um servidor parceiro e pode passar por um Load Balancer a caminho da sua API.

- **Pontuar um pagamento** (60%). A API lê as características do cartão em um Cache e depois pede uma pontuação ao modelo de fraude. O modelo é um classificador: recebe cerca de 20 tokens de características (até cerca de 40) e precisa de cerca de 20 ms por pontuação. O passo do modelo é opcional: se a chamada falhar ou demorar demais, o pagamento é verificado pelas regras e a requisição ainda é bem-sucedida.
- **Registrar um evento de cartão** (40%). A API publica o evento em um Stream. Um processador de streams o lê, o agrega e atualiza as características daquele cartão no Cache, para que a próxima pontuação as veja.

Há cerca de 5 milhões de cartões, e cada requisição é sobre um deles.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O servidor do modelo fica lento** e **Black Friday**. O seu design precisa passar nos três.
