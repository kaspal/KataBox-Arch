# Verificação de e-mail

## O produto

Você cuida do cadastro de um app novo. Uma pessoa digita um endereço de e-mail e uma senha, seu serviço cria a conta, salva um token de verificação e envia um e-mail com um link. A pessoa clica no link e a conta fica verificada. O e-mail pode levar um tempinho: alguns segundos em um dia normal, até um minuto em um dia muito movimentado. Um cadastro que falha não está tudo bem: essa pessoa foi embora. Seu provedor de e-mail envia quantos e-mails por dia você quiser, mas no máximo 100 por segundo. No mês que vem é o dia de lançamento, e a equipe de marketing espera o dobro de cadastros por um tempo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 100 requisições/s |
| Latência p95 | 10.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 900 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

- **Cadastrar-se e receber um e-mail de verificação** (60%). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles gravam a nova conta e seu token no armazenamento de dados. Depois o e-mail sai pelo provedor de e-mail. Se o App Server o entrega a uma fila, um Worker o pega da fila e chama o provedor. Sem fila, o próprio App Server chama o provedor, e a resposta espera por isso. A latência é medida da requisição até o provedor aceitar o e-mail.
- **Clicar no link do e-mail** (40%). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles marcam a conta como verificada no armazenamento de dados.

O provedor de e-mail responde em cerca de 200 ms na mediana, com uma cauda lenta que chega a 1.000 ms no p99. Ele aceita no máximo 100 chamadas por segundo de você, e recusa na hora uma chamada acima desse limite.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **Dia de lançamento: o dobro de cadastros por um minuto**. Seu design precisa passar nos dois.
