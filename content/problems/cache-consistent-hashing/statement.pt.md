# Cluster de cache com hashing consistente

## O produto

Você cuida do catálogo de produtos de uma grande loja online. Cada página de produto pede o produto ao seu serviço de catálogo: o nome, o preço, as fotos e o estoque. Há 4 milhões de produtos. Alguns milhares deles recebem a maior parte das visualizações, mas os compradores também navegam fundo na cauda longa.

O catálogo fica no PostgreSQL. Montar a resposta de um produto junta várias tabelas, então uma leitura leva cerca de 20 ms no banco de dados, lento demais para fazer a cada visualização de página. Um cluster de cache Redis na frente dele responde quase todas as leituras. O cluster tem 8 nós hoje, e a chave de cada produto fica em um deles.

Um cluster de cache não mantém os mesmos nós para sempre. O time de operações adiciona um nó quando falta memória, e às vezes um nó morre e é substituído. A cada vez, o cliente precisa descobrir de novo qual nó guarda qual chave.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20.000 requisições/s |
| Leituras de produto | 98% das requisições |
| Latência p95 | 50 ms ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.800 por mês |

## O tráfego

- **Mostrar um produto** (98%). Um App Server pode ler primeiro um cache. Em uma falha de cache, ele lê o produto de um armazenamento de dados e preenche o cache. Os 4 milhões de produtos têm uma popularidade Zipf de 0,8, e cada produto em cache ocupa cerca de 2 KB.
- **Atualizar um produto** (2%, cerca de 400 por segundo). Um App Server grava o novo preço ou estoque no primário do banco de dados.

Duas configurações são fixadas pelo que o seu time roda. Mantenha-as em cada cartão:

- **Os nós do cartão Cache: 8.** Um único cartão Cache representa o cluster inteiro; a memória dele é o total do cluster. A **distribuição das chaves** do Inspetor decide qual nó guarda uma chave: **hash módulo nós** (o padrão) ou **hashing consistente (anel)**.
- **O tempo de serviço dos cartões SQL: 20 ms**, a consulta do produto.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.
- **O pico da noite**: a partir dos 20 s, por 30 s, o tráfego é 1,3 vez maior.

Mais dois testes são ocultos, e você só vê os nomes deles: **Um nono nó de cache entra no pico** e **Um nó de cache cai e é substituído 20 s depois**. O seu design precisa passar nos quatro.
