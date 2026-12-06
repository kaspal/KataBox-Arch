# Placares esportivos ao vivo

## O produto

Você tem um app de placares ao vivo. Em um dia de jogos, milhões de torcedores mantêm o app aberto, e cada um mantém uma conexão WebSocket com a sua plataforma. Quando um time marca, a atualização é enviada por essa conexão, e o torcedor a vê em menos de um segundo. Os torcedores também abrem páginas de partidas: as escalações, as estatísticas e o placar até ali. Um torcedor desconectado não vê nada, então quase todos precisam ficar conectados o tempo todo, mesmo quando parte da sua plataforma falha.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 2.000 carregamentos de página/s e 5.000.000 de conexões abertas |
| Latência p95 | 1 s ou menos |
| Taxa de erros | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Torcedores conectados | 95% ou mais em cada segundo |
| Orçamento | US$ 1.800 por mês |

## O tráfego

Há dois tipos de requisição:

- **Torcedores acompanhando uma partida**. 5.000.000 de torcedores mantêm uma conexão WebSocket aberta, por meio de um Load Balancer até um WebSocket Gateway. Todos estão conectados desde o início. Cada torcedor recebe uma atualização de placar em média a cada 50 segundos, então a plataforma envia 100.000 mensagens por segundo no total. Para um torcedor, a latência é o tempo para entregar uma atualização. Uma tentativa de conexão recusada conta como erro.
- **Abrir a página de uma partida** (100% do tráfego de páginas, 2.000 rps). A requisição passa por uma borda opcional até um App Server, depois por um Cache opcional e um banco de dados. Há 2.000 partidas, e algumas grandes recebem a maior parte das visualizações (Zipf 1,0).

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia de jogos movimentado**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Um gol no último minuto** e **Um gateway cai no intervalo**. O seu design precisa passar nos três.
