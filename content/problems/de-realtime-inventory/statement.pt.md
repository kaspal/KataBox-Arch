# Estoque quase em tempo real

## O produto

Um varejista tem 100 lojas, cada uma com cerca de 2.000 itens: 200.000 contagens de estoque. O banco de estoque, PostgreSQL, é o registro oficial: toda venda no caixa, entrega e devolução confirma uma mudança ali. O site e o app da loja mostram "restam 4 na sua loja" e "retire hoje" a partir de um modelo de leitura, uma cópia de cada contagem no Redis, para que milhares de compradores por segundo nunca toquem o banco de dados.

A questão é quão atual essa cópia está. Um comprador que dirige até uma loja pela última unidade, porque o app disse que ela estava lá, foi decepcionado por uma leitura desatualizada. O negócio quer toda mudança no modelo de leitura em até um segundo depois do commit, e pouquíssimas leituras mostrando uma contagem desatualizada, também durante a promoção de fim de semana.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 5.050 requisições/s |
| Latência p95 (mudanças de estoque medidas até o modelo de leitura tê-las) | 500 ms ou menos |
| Leituras desatualizadas | 5% ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Mudanças perdidas | 0 |
| Orçamento | US$ 1.200 por mês |

## O tráfego

- **Consultar o estoque de um item em uma loja** (cerca de 5.000 por segundo). O app pode passar por um load balancer e chega ao seu App Server, que lê a contagem do Cache (cache-aside). Em uma falha de cache ele lê o PostgreSQL e preenche o Cache.
- **Uma venda ou entrega muda o estoque de um item** (cerca de 50 por segundo). O App Server confirma a mudança no PostgreSQL. Então a captura de dados de mudança assume: o PostgreSQL publica cada mudança confirmada em um Stream (uma ligação Publicar a partir do banco de dados, representando o Debezium lendo o write-ahead log). Um consumidor, um Worker ou um Stream Processor, a pega, lê no PostgreSQL as reservas abertas do item para calcular quantas unidades ainda podem ser prometidas, e grava o resultado no Cache. Uma mudança é medida até a conclusão: do caixa até o modelo de leitura tê-la. A resposta do próprio caixa sai no commit.

Itens populares são tanto consultados quanto vendidos com mais frequência que o resto. Uma leitura é **desatualizada** quando a cópia daquela contagem no Cache é mais antiga que a última mudança confirmada da contagem.

Um Stream entrega uma mudança por partição por vez, e um consumidor segura um slot (Instâncias × Concorrência por instância) enquanto lê as reservas e grava no Cache, cerca de 10 ms no total. Se o Stream estiver fora do ar ou cheio, as mudanças confirmadas esperam no log do PostgreSQL (o Buffer de CDC dele, 300 s) em vez de se perderem.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outro teste é oculto, e você vê só o nome dele: **Promoção de fim de semana: vinte vezes as mudanças de estoque**. Os compradores também consultam o estoque com mais frequência durante a promoção. Seu design precisa passar nos dois.
