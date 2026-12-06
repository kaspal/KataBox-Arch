# Feature store de ML

## O produto

Sua empresa roda modelos de machine learning que fazem previsões sobre os usuários enquanto eles usam o app: o que recomendar, se uma sessão parece arriscada. Cada previsão precisa das features do usuário, uma linha de cerca de 2 KB de números sobre esse usuário (compras desta semana, tempo desde a última visita, e assim por diante). Você opera o feature store: o serviço que entrega essas features.

Ele tem três clientes. Os servidores de modelo leem as features de um usuário para cada previsão, e precisam da resposta rápido. O app envia eventos (um clique, uma compra), e um job de stream transforma cada evento em features atualizadas para aquele usuário, que os servidores de modelo devem ver em instantes. E os jobs de treinamento dos cientistas de dados leem grandes lotes de features históricas do Data Warehouse, onde toda feature também chega. Os modelos em si rodam em outro lugar e não fazem parte deste problema.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 (respostas às leituras e conclusão das atualizações) | 50 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Atualizações perdidas | 0 |
| Orçamento | US$ 8.400 por mês |

## O tráfego

- **Ler as features de um usuário para uma previsão** (80%). A requisição pode passar por um load balancer e chega aos seus App Servers. Eles podem olhar primeiro em um Cache (cache-aside: em uma falha de cache, a resposta do armazenamento preenche o Cache) e depois ler a linha do usuário de um NoSQL Store ou do Data Warehouse. Há 1.000.000 de usuários, e os mais ativos fazem a maioria das leituras (uma popularidade Zipf de 1,2).
- **Atualizar as features de um usuário a partir de um evento** (19,8%). Um App Server publica o evento em um Stream. Um Stream Processor o consome e grava as novas features do usuário no armazenamento online: um NoSQL Store, ou um Cache gravado diretamente. Essa latência é medida até a conclusão: do evento até o armazenamento online ter as novas features. Ela mede o quão atualizadas as features estão. Os eventos seguem a mesma popularidade das leituras.
- **Ler features de treinamento** (0,2%). Um job de treinamento consulta o serviço de features offline, um Microservice, que roda uma consulta no Data Warehouse que varre cerca de 0,5 GB de histórico.

O Data Warehouse (Snowflake por padrão) gasta cerca de 300 ms em cada consulta antes de ler qualquer dado, mais a varredura: cerca de 0,5 s a mais para uma leitura de treinamento, a 1 GB/s. Cada instância roda 8 consultas por vez ("Concorrência por instância"); as demais esperam na sua fila. Uma instância varre 1 GB/s no total, dividido entre as consultas que rodam nela ao mesmo tempo. O Snowflake cobra uma instância apenas enquanto ela está rodando, mais o seu tempo de auto-suspend.

Um Stream entrega um registro por partição de cada vez, e um slot do Stream Processor segura um registro até que sua escrita no armazenamento online termine. Quantos registros ficam em andamento ao mesmo tempo é o menor entre as partições do Stream e os slots do Stream Processor (instâncias × concorrência por instância).

O job diário que carrega as features no warehouse, e a primeira cópia das features de cada usuário no armazenamento online, acontecem antes de os testes começarem. Os testes não os incluem.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas seus nomes: **Uma promoção: o triplo do tráfego durante 30 s** e **O processador de stream fica lento durante 30 s: as features ainda precisam chegar em até 1 s**. Seu design precisa passar nos três.
