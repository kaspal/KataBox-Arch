# Campanhas de e-mail em massa

## O produto

Você tem uma plataforma de marketing. Os seus clientes escrevem uma campanha, escolhem o público e clicam em enviar, e a sua plataforma entrega os e-mails, um por destinatário. Você não opera servidores de e-mail: todo e-mail sai por um provedor de e-mail externo, e esse provedor define com que rapidez você pode enviar. Uma campanha pode chegar um pouco mais tarde do que o planejado, e ninguém se importa. O que incomoda um cliente é um destinatário que nunca recebe o e-mail, então nenhum pode ser perdido.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 500 e-mails/s |
| Latência de conclusão p95 | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 3.300 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Não há API voltada ao usuário aqui. Um Scheduler dispara a cada segundo e publica os e-mails daquele segundo em uma Queue.

- **Enviar um e-mail de campanha** (100%). Um Worker pega o e-mail da Queue e chama o provedor de e-mail. A latência é medida desde o momento em que o e-mail é publicado até o provedor aceitá-lo.

O provedor responde em cerca de 150 ms na mediana, com uma cauda lenta que chega a 1,2 s. Ele também tem um limite de taxa: aceita no máximo 800 chamadas por segundo vindas de você. As chamadas acima do limite são recusadas (um HTTP 429) e contam como falha, então o e-mail precisa ser tentado de novo mais tarde, ou se perde. Um Worker mantém o seu slot durante a chamada inteira.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma campanha normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O provedor reduz o seu limite de taxa** e **Duas campanhas se sobrepõem**. O seu design precisa passar nos três.
