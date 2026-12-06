# Carrinho de compras

## O produto

Você opera o serviço de carrinho de uma grande loja online. Os compradores olham o carrinho, adicionam e removem itens e finalizam a compra. Há 2.000.000 de carrinhos. A maioria dos dias é tranquila, mas liquidações e ofertas relâmpago trazem multidões repentinas, e a camada de aplicação escala para atendê-las. Uma mudança no carrinho nunca pode se perder: um comprador que adiciona um item espera vê-lo lá na hora de pagar.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 6.000 rps |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 1% ou menos |
| Orçamento | US$ 1.800 por mês |
| Escritas perdidas | Nenhuma |

## O tráfego

As requisições entram por uma borda opcional até os seus servidores de aplicação. Cada requisição toca um dos 2.000.000 de carrinhos.

- **Ver o carrinho** (60%). O app lê o carrinho, primeiro de um cache se você tiver um, e do banco de dados em caso de falha de cache.
- **Adicionar ou remover um item** (30%). O app grava a mudança no primário do banco de dados e depois atualiza o carrinho no cache, se você tiver um.
- **Finalizar a compra** (10%). O app grava o pedido no primário do banco de dados.

Este problema conta as conexões com o banco de dados. O PostgreSQL aceita no máximo 1.700 conexões (o seu max_connections, o valor de um RDS db.m5.xlarge). Cada vaga do app que fala diretamente com o banco de dados mantém uma conexão, então um cartão de App Server mantém instâncias × concorrência conexões. As conexões acima do limite são recusadas, e as requisições que precisavam delas falham.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma tarde normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, e você vê apenas os nomes deles: **A liquidação começa** e **Uma oferta relâmpago ao meio-dia**. Seu design precisa passar nos três.
