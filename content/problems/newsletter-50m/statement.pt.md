# Newsletter para 50 milhões de leitores

## O produto

Você opera a plataforma de e-mail de um grande site de notícias. Ela envia dois tipos de e-mail pelo mesmo provedor de e-mail externo. O e-mail transacional é o que uma pessoa está esperando agora mesmo: uma redefinição de senha, um código de acesso, um recibo. A newsletter é o que 50 milhões de leitores recebem uma vez por semana, e algumas edições menores saem aos poucos todos os dias.

Ninguém se importa se a newsletter chega uma hora depois de a primeira ter saído. Todo mundo se importa se a redefinição de senha que acabou de pedir leva um minuto. E nenhum e-mail pode se perder, de nenhum dos dois tipos.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 700 e-mails/s em um dia normal |
| Latência p95 | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.000 por mês |
| E-mails perdidos | Nenhum |

## O tráfego

- **Enviar um e-mail transacional** (30%). Um app do produto chama a Mail API, um App Server, possivelmente passando por um componente de borda como um Load Balancer. A API publica o e-mail em um broker, e um Worker o pega e chama o provedor de e-mail. Ele é medido até a conclusão: da requisição até o provedor aceitar o e-mail.
- **Enviar um e-mail da newsletter** (70%). Um Scheduler, o job da newsletter, publica e-mails da newsletter em um broker, e um Worker pega cada um e chama o provedor. As mensagens da newsletter são marcadas como trabalho em volume. Elas são medidas só até o broker aceitá-las: a newsletter pode levar horas para sair.

No envio semanal, o job publica a edição muito mais rápido do que qualquer provedor conseguiria entregar, e o resto espera na fila.

O provedor responde em cerca de 150 ms na mediana, com uma cauda lenta que chega a 1,2 s. Ele aceita no máximo 1.500 chamadas por segundo de você. Uma chamada acima desse limite é recusada (um HTTP 429) e falha, e o e-mail precisa ser tentado de novo. Um Worker mantém seu slot durante a chamada inteira.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal, com a newsletter saindo aos poucos**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **A newsletter semanal sai para 50 milhões de leitores** e **Uma onda de redefinições de senha durante o grande envio**. Seu design precisa passar nos três, com erros abaixo de 0,1% e nenhum e-mail perdido.
