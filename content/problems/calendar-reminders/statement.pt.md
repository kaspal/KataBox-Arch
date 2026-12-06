# Lembretes de calendário

## O produto

Você cuida dos lembretes de um app de calendário. As pessoas adicionam reuniões, aulas e chamadas, e pedem para ser lembradas: no início, ou 5, 10 ou 15 minutos antes. Um lembrete é uma notificação push no celular. Ele só é útil se chega na hora: um "sua reunião começa agora" que aparece um minuto depois é pior que nada.

A maioria das reuniões começa na hora cheia. Então a maioria dos lembretes vence nos mesmos poucos minutos e, dentro desses minutos, no mesmo segundo. Seu relógio não se importa: ele dispara cada lembrete na hora dele, todos de uma vez.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 lembretes/s |
| Tempo de entrega p95 | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.100 por mês |
| Lembretes perdidos | Nenhum |

O tempo de entrega é medido da hora de vencimento do lembrete até o provedor de push aceitá-lo.

## O tráfego

- **Enviar um lembrete** (100%). Um Scheduler (o relógio dos lembretes) publica cada lembrete vencido em um broker. Um Worker o pega, gasta cerca de 5 ms preparando a mensagem e chama o provedor de push. O Worker mantém seu slot durante a chamada inteira.

O provedor de push responde em cerca de 40 ms na mediana, com uma cauda lenta que chega a 300 ms no p99. Ele aceita no máximo 6.000 chamadas por segundo da sua conta. Uma chamada acima do limite é recusada (um HTTP 429): o Worker falha aquela mensagem, e o broker tenta de novo mais tarde, até o limite de novas tentativas.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um minuto tranquilo**: o tráfego acima, no pico, sem nada vencendo na hora cheia.

Mais um teste é oculto, e você vê só o nome dele: **A hora cheia**. Seu design precisa passar nos dois.
