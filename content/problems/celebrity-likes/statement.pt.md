# Contadores de curtidas em escala de celebridade

## O produto

Você cuida de um app de compartilhamento de fotos. Todo post mostra quantas curtidas tem, e o número muda enquanto as pessoas assistem. Na maioria das noites as curtidas se espalham por um milhão de posts. Aí uma celebridade com cem milhões de seguidores publica uma foto, e na meia hora seguinte esse único post leva quase metade de todas as curtidas da plataforma, e quase metade de todas as visualizações de um contador de curtidas.

Toda curtida é primeiro gravada em um stream: o stream é o log durável de curtidas, que outras equipes leem para analytics. Consumidores leem o log e mantêm o contador de cada post atualizado. Uma curtida aparece na contagem quando o consumidor dela a grava.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 8.000 requisições/s em uma noite comum |
| Latência p95 | 500 ms ou menos, de uma curtida até o contador atualizado, e para uma leitura da contagem |
| Erros | 0,1% ou menos |
| Curtidas perdidas | nenhuma |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.320 por mês |

## O tráfego

- **Curtir um post** (25%, 2.000 por segundo). A requisição pode passar por um load balancer e chega a um App Server, que publica a curtida em um stream. Um worker a consome e grava o contador do post, seja em um cache usado como armazenamento, seja em um banco de dados. Sua latência é medida até o contador ser gravado.
- **Ler a contagem de curtidas de um post** (75%, 6.000 por segundo). Um App Server lê o contador, de um cache ou de um banco de dados.

Há 1.000.000 de posts. Em uma noite comum alguns são mais populares que o resto (uma popularidade Zipf de 1,0): o post mais popular recebe cerca de 7% das curtidas e das leituras. Os dois tipos de requisição usam as mesmas chaves: as curtidas de um post e as leituras da sua contagem vão para o mesmo contador.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite comum**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **Uma celebridade publica uma foto**. Seu design precisa passar nos dois.
