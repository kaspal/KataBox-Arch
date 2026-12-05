# Checkout e estoque

## O produto

Você administra uma loja online. A maioria dos visitantes só navega: abre páginas de produtos, compara e abre mais algumas. Alguns compram. Uma compra guarda o pedido, reserva o estoque para que o item não seja vendido duas vezes e cobra o cartão por meio de um provedor de pagamentos externo. Você não controla o provedor de pagamentos, e em um dia ruim ele fica lento. Faça ele o que fizer, a loja precisa continuar respondendo, e um pedido que um comprador fez nunca pode sumir em silêncio.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 4.000 requisições/s |
| Leituras | 80% das requisições |
| Latência p95 | 800 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 6.200 por mês |
| Mensagens perdidas | Nenhuma |

A latência é medida até o comprador receber uma resposta.

## O tráfego

Os compradores chegam à Shop API, um App Server, normalmente por meio de um Load Balancer.

- **Ver produtos** (80%). O App Server lê o produto, primeiro de um Cache se o seu design tiver um, senão do banco de dados. Há 50.000 produtos, e a popularidade deles segue uma curva Zipf 1,1: um pequeno grupo de produtos recebe a maioria das visualizações.
- **Fazer um pedido** (20%). O App Server escreve o pedido e reserva o estoque no banco de dados primário. Depois o cartão é cobrado pelo provedor de pagamentos, que responde em cerca de 300 ms na mediana, com uma cauda lenta que chega a 1,5 s. A cobrança pode ser entregue a uma fila, onde um Worker a pega e chama o provedor. Se o App Server não tiver fila onde publicar, ele mesmo chama o provedor, segura a vaga durante toda a chamada, e o comprador espera por ela.

Se você colocar os produtos em cache, uma página de produto pode mostrar um nível de estoque com até um tempo de vida do cache de atraso enquanto os pedidos o mudam. Aqui não tem problema: leituras desatualizadas não são avaliadas, porque o próprio pedido reserva contra o banco de dados.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **O provedor de pagamentos fica lento** e **Tempestade de cliques duplos (pedidos ×2)**. O seu design precisa passar nos três.
