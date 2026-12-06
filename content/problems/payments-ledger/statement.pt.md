# Livro-razão de pagamentos

## O produto

Você opera o núcleo que movimenta o dinheiro de um app de pagamentos. Toda transferência tira um valor de uma conta e o dá a outra, e o app precisa lembrar de cada uma para sempre. O livro-razão é o registro de toda transferência, em ordem, e é a fonte da verdade. Os saldos das contas são o que as pessoas olham, mas são só um resumo do livro-razão, mantido atualizado a partir dele. Quando o app diz "pronto" a um cliente, aquela transferência nunca pode sumir, mesmo que uma máquina de banco de dados morra no segundo seguinte.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 transferências/s |
| Latência p95 até concluir | 3 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 3.600 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Há um tipo de requisição, e toda requisição segue o mesmo caminho.

- **Fazer uma transferência** (100%). Os apps de pagamento chegam à Ledger API, um App Server, geralmente por um Load Balancer. O App Server faz o commit da transferência em um banco de dados SQL, o livro-razão, e o cliente recebe a resposta assim que o commit termina. O livro-razão então publica a mudança confirmada em um stream (change data capture). Um Worker a pega do stream e atualiza os saldos das contas em um banco de dados NoSQL. Há 5 milhões de contas.

A latência é medida até a conclusão: até o saldo ser atualizado, não só até o cliente receber a resposta. Uma transferência confirmada que nunca chega aos saldos conta como perdida.

Nenhum provedor externo está envolvido.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **Uma tempestade de novas tentativas** e **O primário do livro-razão falha no meio de uma transferência**. Seu design precisa passar nos três.
