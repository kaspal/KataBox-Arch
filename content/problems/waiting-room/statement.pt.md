# Sala de espera virtual para uma venda de 1 milhão de pessoas

## O produto
Uma empresa de games vende um pacote limitado de console pela própria loja online. Um milhão de pessoas se cadastraram para serem avisadas quando a venda abrir, e no dia todas estão com a página aberta, esperando. No momento em que ela abre, elas apertam Comprar nos mesmos poucos segundos.

Comprar é um checkout no banco de dados SQL da loja: uma transação que reserva o estoque, grava o pedido e as linhas dele, e registra o pagamento. Ela lê e grava cerca de 192 KB de linhas e páginas de índice, então o banco de dados leva cerca de 4 vezes mais tempo do que para uma escrita pequena: cerca de 20 ms na mediana. O banco de dados roda 100 transações ao mesmo tempo (a concorrência dele).

Um comprador pode esperar a vez dele, desde que ela chegue. Uma página que diz "você está na fila" tudo bem; uma página de erro não, e ninguém que apertou Comprar pode ser descartado.

## O que você precisa cumprir
| Meta | Alvo |
| --- | --- |
| Tráfego de pico antes da venda | 400 requisições/s |
| Tempo p95 até um checkout concluído, antes da venda | 1 s ou menos |
| Tempo p95 até um checkout concluído, quando a venda abre | 60 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Compradores perdidos | 0 |
| Orçamento | US$ 1.000 por mês |

## O tráfego
- **Entrar na venda e fazer o checkout** (100%). A requisição pode passar por componentes de borda, como um load balancer, e então chega à porta de entrada da loja em um App Server. Dali, das duas uma:
  - o App Server roda ele mesmo o checkout no primário do banco de dados SQL, e o comprador espera por ele; ou
  - o App Server coloca o comprador em uma Queue, a sala de espera, e responde na hora com um lugar na fila. Admission Workers pegam os compradores da Queue em ordem e rodam o checkout deles no primário do banco de dados SQL.

O tempo de um comprador é medido de quando ele aperta Comprar até o checkout dele ser confirmado, seja qual for o caminho. Admitir um comprador custa a um worker cerca de 5 ms de trabalho próprio, mais a chamada de checkout: defina o tempo de serviço dos seus Admission Workers como 5 ms.

## Os testes
Um teste é visível. Você pode rodá-lo quantas vezes quiser:
- **A véspera da venda**: o tráfego acima, no pico.

Outro teste é oculto, e você vê só o nome dele: **A venda abre**. Seu design precisa passar nos dois.
