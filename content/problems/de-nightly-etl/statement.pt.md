# Exportação noturna do PostgreSQL

## O produto

Você cuida de uma loja online. Os pedidos dela vivem em um único banco de dados PostgreSQL, e o app da loja os lê e atualiza o dia todo e a noite toda. Toda noite a equipe de dados copia os pedidos desse banco para os seus arquivos de analytics: um job de exportação, iniciado por um scheduler, lê a tabela de pedidos página por página. As pessoas continuam comprando à noite, então a exportação roda enquanto o app está ocupado, e o app precisa continuar rápido enquanto isso.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s (requisições do app e páginas da exportação juntas) |
| Latência p95 | 300 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 1.700 por mês |

O p95 conta toda requisição: para o app, o tempo até a resposta; para uma página da exportação, o tempo do momento em que ela entra na fila até a página ter sido lida do banco de dados.

## O tráfego

- **Abrir um pedido** (60%, 1.200 por segundo). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles leem um pedido do banco de dados.
- **Atualizar um pedido** (10%, 200 por segundo). O mesmo caminho, mas o App Server grava o pedido, então ele precisa ir ao primário do banco de dados.
- **Exportar uma página de pedidos** (30%, 600 páginas por segundo). Um card Scheduler publica uma mensagem por página em uma Queue. Workers de exportação consomem as mensagens e leem cada página do banco de dados. Uma página é grande, cerca de 576 KB, então ela leva muito mais tempo no banco de dados do que ler um pedido: cerca de 10 vezes mais. Gravar os arquivos de analytics não faz parte deste problema.

Uma exportação real roda por horas toda noite. O simulador não consegue rodar horas, então cada teste simula de um a um minuto e meio da exportação no seu ritmo de trabalho.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite com a exportação rodando**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes: **A exportação leva 3× os dados** e **Uma réplica falha durante a exportação**. Seu design precisa passar nos três.
