# Clickstream para um lakehouse

## O produto

Você mantém um serviço de analytics de produto. Seus clientes colocam um pequeno script nos sites deles, e cada navegador envia os cliques para você em lotes de cerca de 20. Você guarda todos os cliques em uma tabela do lago em armazenamento de objetos, e os seus clientes olham gráficos do tráfego deles: cada vez que um gráfico atualiza, ele roda uma consulta sobre a última hora de cliques. A tabela guarda um ano de cliques, cerca de 730 GB de arquivos colunares comprimidos (cerca de 2 GB por dia, cerca de 85 MB por hora). Os cliques podem chegar à tabela alguns segundos atrasados, mas nenhum pode se perder, e um gráfico não pode travar.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 200 requisições/s |
| Latência p95 | 4 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Lotes de cliques perdidos | 0 |
| Orçamento | US$ 30.000 por mês |

O p95 conta todas as requisições: um lote de cliques até ser escrito na tabela, e uma atualização de gráfico até receber a resposta.

## O tráfego

- **Enviar um lote de eventos de clique** (90%). A requisição pode passar por um load balancer e chega aos seus App Servers, que a publicam em um Stream. Um Processador de streams a consome e a escreve na Tabela lakehouse. O lote conta como concluído quando está na tabela.
- **Atualizar um gráfico do painel** (10%). A requisição pode passar por um load balancer e chega aos seus App Servers, que enviam a consulta a um Data warehouse. O warehouse lê a Tabela lakehouse no lugar (conecte-o à tabela com uma conexão Consulta) e varre a última hora de cliques. A tabela muda a cada segundo, então o mesmo gráfico nunca recebe uma resposta em cache.

Quanto tempo uma varredura leva depende da tabela:

- **Particionamento.** Sem partições, uma consulta lê o ano inteiro. Por dia, ela lê o dia inteiro de que precisa; por hora, só a hora.
- **Arquivos.** O Processador de streams faz commit de arquivos pequenos, de cerca de 50 KB cada. Sem compactação, a tabela os mantém. Com compactação, eles são reescritos em arquivos do tamanho-meta de arquivo da tabela. Cada arquivo custa à consulta o tempo de abri-lo, seja qual for o tamanho.
- **Taxa de varredura.** As instâncias de um warehouse dividem a taxa de varredura entre as consultas que rodam ao mesmo tempo.

Um painel desiste depois de 5 s (o timeout padrão do Cliente), e essa atualização conta como falha. Um App Server segura a vaga enquanto espera o warehouse.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um dia de lançamento traz 5× o tráfego** e **O processador de streams cai por 20 s**. O seu design precisa passar nos três.
