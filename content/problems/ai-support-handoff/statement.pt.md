# Bot de suporte com passagem para uma pessoa

## O produto

O chat de suporte da sua empresa é atendido por um bot construído sobre um modelo de linguagem hospedado. A maioria das conversas termina ali. Mas quando um cliente digita "Quero falar com uma pessoa", o bot escreve um resumo curto da conversa e abre um ticket no helpdesk em que seus agentes humanos trabalham. Esse helpdesk é um produto SaaS com API própria: geralmente rápida, às vezes lenta, de vez em quando fora do ar. O cliente deve receber "Uma pessoa vai responder por e-mail dentro de uma hora" imediatamente, faça o helpdesk o que fizer, e nenhum ticket pode se perder.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 10 mensagens/s |
| Latência p95 | 6.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Tickets perdidos | nenhum |
| Orçamento | US$ 72.000 por mês |

## O tráfego

- **O bot responde a mensagem de um cliente** (90%). A mensagem chega aos seus App Servers, que chamam o modelo e devolvem a resposta dele.
- **O cliente pede uma pessoa: resumir e abrir um ticket no helpdesk** (10%). O App Server chama o modelo para escrever o resumo. Depois o ticket vai para a API do helpdesk, seja por uma Queue até um Worker que o abre, seja pelo próprio App Server, esperando a resposta. O tempo medido vai até o cliente receber a resposta; com uma Queue, é quando o ticket está na Queue.

Uma mensagem envia cerca de 600 tokens ao modelo (1.200 no p95: a conversa até ali e as instruções) e recebe cerca de 60 de volta (150 no p95). Seu cartão Model Inference é a Claude API com os padrões, exceto que os limites da sua conta são um Limite de requisições por minuto de 4.000 e um Limite de tokens por minuto de 1.000.000 (o simulador os aplica a todo cartão Claude API; o Inspector os mostra somente leitura).

A API do helpdesk responde em cerca de 250 ms (1.200 ms no p99) e aceita até 15 chamadas por segundo. Você pode desenhá-la como um cartão Third-Party API com Provedor "helpdesk", ou deixá-la de fora: as chamadas chegam ao provedor de qualquer jeito. Uma chamada que falha, estoura o tempo ou é recusada faz falhar a requisição que a fez, a menos que haja nova tentativa. O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **A API do helpdesk leva 20 s por chamada durante um minuto** e **O helpdesk cai por 45 s**. Seu design precisa passar nos três.
