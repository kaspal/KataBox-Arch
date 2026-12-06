# Matchmaking de partidas

## O produto

Você opera o matchmaking de um jogo online. Um jogador aperta "Buscar partida", e o seu serviço o coloca em uma fila. Um matcher tira jogadores da fila, monta uma partida e a grava no banco de dados, e então o jogo pode começar. Seus jogadores estão na América do Norte e na Europa. Ninguém espera uma partida em um instante, mas um jogador que espera por minutos, ou cuja requisição some, fecha o jogo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 até a conclusão | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 3.500 por mês |
| Requisições perdidas | Nenhuma |

## O tráfego

- **Buscar partida** (100%). A requisição passa por um App Server, que coloca o jogador em uma fila e responde na hora. Um Worker matcher tira o jogador da fila, forma a partida (cerca de 200 ms de trabalho) e a grava em um banco de dados NoSQL. A latência é medida até a conclusão: da requisição até a partida estar gravada.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite durante a semana**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **Sábado à noite** e **Uma região fica fora do ar**. Seu design precisa passar nos três.
