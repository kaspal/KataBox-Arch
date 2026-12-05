# Failover de provedor de chat

## O produto

Você opera o assistente de suporte dentro de um app de compras. Um cliente digita uma pergunta, seu backend a envia a um modelo de linguagem hospedado com algum contexto sobre o pedido dele, e a resposta chega em streaming no chat. Você compra o modelo de um provedor externo, e provedores têm dias ruins: às vezes a API está fora do ar, e às vezes ela aceita as chamadas e nunca responde. Um cliente preso em um spinner por um minuto desiste e liga para o suporte, então o assistente deve continuar respondendo mesmo quando um provedor falha. Você também tem uma conta com um segundo provedor.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 20 mensagens/s |
| Latência p95 (resposta inteira) | 6.000 ms ou menos |
| p95 do tempo até o primeiro token | 1.500 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 190.000 por mês |

## O tráfego

- **Enviar uma mensagem de chat** (100%). A mensagem pode passar por um load balancer e chega aos seus App Servers. Cada App Server chama um modelo de chat (um cartão Model Inference com o Tipo de modelo "Chat (geração de texto)") e espera a resposta inteira. Um prompt tem cerca de 600 tokens (até cerca de 1.500), e uma resposta cerca de 60 tokens (até cerca de 150).

O app de chat espera até 30 s por uma resposta: defina o Timeout do cliente Web em 30.000 ms.

Suas duas contas de provedor têm estes limites por minuto. O simulador os aplica a todo cartão daquele provedor (o Inspector os mostra, somente leitura):

| Cartão | Limite de requisições por minuto | Limite de tokens por minuto |
| --- | --- | --- |
| Claude API | 4.000 | 2.000.000 |
| OpenAI API | 1.500 | 1.000.000 |

Uma chamada acima de um limite é recusada na hora (um HTTP 429). Quando um App Server está conectado a mais de um modelo de chat, ele envia as chamadas a eles alternadamente. Os health checks percebem um cartão que para de responder depois de cerca de 4 s, e a partir daí os App Servers o pulam; um cartão que responde devagar continua parecendo saudável.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um provedor de modelo fica fora do ar por 60 s** e **Um provedor de modelo trava por 60 s**. Em ambos, o provedor que falha pode ser qualquer um dos seus dois. Seu design precisa passar nos três.
