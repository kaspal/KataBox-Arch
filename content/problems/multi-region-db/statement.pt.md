# Banco de dados multirregião

## O produto

Você mantém o banco de dados de pedidos de uma loja online que vende na América, na Europa e na Ásia. Os clientes consultam os seus pedidos o tempo todo, e de vez em quando fazem ou alteram um. Os App Servers da loja já rodam em três regiões de nuvem; o seu trabalho é o banco de dados por trás deles. A regra da empresa é rígida: depois que um cliente viu "pedido confirmado", esse pedido precisa existir, mesmo que uma região inteira seja perdida um instante depois. Alguns segundos de checkouts com falha durante uma queda são aceitáveis. Um pedido confirmado que desaparece em silêncio não é.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s |
| Leituras | 90% das requisições |
| Latência p95 | 450 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.000 por mês |
| Pedidos confirmados perdidos | Nenhum |

## O tráfego

Os clientes chegam à loja por uma borda, como DNS e um Load Balancer em cada região, depois um App Server, a Orders API, e depois um banco de dados SQL. Há 5 milhões de pedidos, e a popularidade deles segue uma curva Zipf de 0,8: pedidos recentes são consultados mais que os antigos.

- **Consultar um pedido** (90%). O App Server lê o pedido no banco de dados.
- **Fazer ou alterar um pedido** (10%). O App Server grava o pedido no primário do banco de dados.

Você pode colocar cards em regiões. Uma chamada entre duas regiões leva 70 ms em cada sentido. Uma leitura vai para um membro do banco de dados na própria região de quem chama, quando há um; uma escrita sempre vai para o primário, onde quer que ele esteja.

Por padrão, um primário confirma um commit na hora e o envia às suas réplicas, que ficam cerca de 50 ms atrás. A configuração `sync` de um card SQL pode fazer o commit esperar uma réplica, ou a maioria dos membros, antes de ser confirmado. Se o primário morre, uma réplica é promovida depois do tempo de failover, e o que o primário antigo confirmou mas ainda não tinha enviado se perde.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **A região do primário apaga** e **A região de uma réplica apaga**. O seu design precisa passar nos três.
