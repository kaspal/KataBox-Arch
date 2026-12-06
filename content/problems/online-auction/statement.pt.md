# Leilão online

## O produto

Você opera o backend de lances de um site de leilões online. Milhares de leilões terminam toda noite, cada um em um horário marcado, e a maioria dos lances em um item popular chega nos seus últimos segundos. Um lance só é aceito se superar o maior lance atual. Todos que acompanham um leilão mantêm a página aberta, com uma conexão WebSocket com o seu site, e cada novo maior lance é enviado a eles na hora, para que saibam se ainda estão ganhando. Dois lances nunca podem ser informados de que ambos lideram, e um lance menor nunca pode substituir um maior.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s e 300.000 conexões abertas |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Espectadores conectados | 95% ou mais em cada segundo |
| Orçamento | US$ 1.800 por mês |

## O tráfego

Há três tipos de requisição:

- **Participantes acompanhando um leilão**. 300.000 participantes mantêm uma conexão WebSocket aberta, por uma borda até um gateway WebSocket, e estão conectados desde o início. Cada um recebe um novo maior lance em média a cada 5 segundos, então o site envia 60.000 mensagens por segundo no total. Para quem acompanha, a latência é o tempo que um novo maior lance espera no gateway antes de sair. Uma tentativa de conexão recusada conta como erro.
- **Abrir a página de um leilão** (60% das requisições). Um App Server lê o leilão, passando por um cache se você adicionar um, a partir do armazenamento de dados. 500.000 leilões estão abertos, e os populares recebem a maioria das visualizações (Zipf 1,0).
- **Dar um lance** (40%). Um App Server lê o maior lance do leilão no armazenamento de dados e depois grava o novo maior lance. 20% dos lances são em um de 50 leilões nos seus últimos segundos. Se dois lances leem o mesmo maior lance antes que qualquer um grave, os dois participantes são informados de que lideram, e o lance menor pode sobrescrever o maior. O simulador conta isso como um conflito.

O p95 conta requisições e envios juntos. Há muito mais envios do que requisições, então uma fila acumulada de envios aparece nele na hora.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite movimentada**: o tráfego acima, no pico.

Há mais um teste oculto, e você vê apenas o nome dele: **Os últimos segundos dos grandes leilões**. Seu design precisa passar nos dois.
