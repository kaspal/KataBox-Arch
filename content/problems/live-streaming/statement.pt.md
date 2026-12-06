# Transmissões ao vivo com chat

## O produto

Você cuida de um site de transmissões ao vivo. Os streamers entram ao vivo, e os espectadores assistem no navegador. O player não mantém um único download longo de vídeo: a cada poucos segundos ele busca o próximo segmento curto da transmissão. Ao lado do vídeo fica o chat do canal, onde os espectadores enviam mensagens e cada espectador no chat as vê chegar por uma conexão WebSocket aberta. Alguns canais grandes atraem a maior parte da audiência, e quando um streamer manda os seus espectadores para outro canal (uma raid), o chat desse canal é inundado em um instante.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 5.000 rps e 200.000 conexões de chat abertas |
| Latência p95 | 300 ms ou menos |
| Taxa de erros | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Espectadores conectados ao chat | 95% ou mais em cada segundo |
| Orçamento | US$ 19.000 por mês |

## O tráfego

Há três tipos de requisição:

- **Buscar o próximo segmento de vídeo** (95%, 4.750 rps). O player busca um segmento no armazenamento de objetos, por uma borda opcional na frente dele. Há 3.000 segmentos ao vivo a qualquer momento, e os canais grandes recebem a maior parte das buscas (Zipf 1,2).
- **Enviar uma mensagem no chat** (5%, 250 rps). A mensagem passa por uma borda opcional até um App Server, que a grava em um banco de dados.
- **Espectadores no chat**. 200.000 espectadores mantêm uma conexão WebSocket aberta, por um load balancer até um gateway de WebSocket. Todos estão conectados desde o início. Cada espectador recebe 0,5 mensagem de chat por segundo em média, então a plataforma envia 100.000 mensagens por segundo no total. Para um espectador, a latência é o tempo para entregar uma mensagem. Uma tentativa de conexão recusada conta como erro.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Uma raid inunda um canal** e **O armazenamento de origem fica lento**. O seu design precisa passar nos três.
