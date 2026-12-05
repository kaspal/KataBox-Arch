## 1

Três tipos de memória, três jeitos de lê-los. Qual deles precisa de uma busca pelo significado, e qual só de uma consulta por id? Depois conte as buscas: no pico, quantas recuperações rodam ao mesmo tempo, e quantas um shard consegue executar?

## 2

Buscas em andamento = buscas por segundo × tempo por busca. Em um dia normal, 350 recuperações por segundo a cerca de 30 ms cada (um pouco mais em média) deixam um shard cerca de 80% ocupado. Uma rotina executa várias etapas de planejamento, cada uma com uma recuperação, então às 9:00 as recuperações se multiplicam. Dividir as memórias em mais shards quase não encurta uma busca; o que isso acrescenta são mais 16 buscas ao mesmo tempo por shard.

## 3

Um AWS ALB na frente de 2 App Servers Go. Um Vector Database Qdrant com "Vetores (milhões)" 800 e 4 shards para a recuperação. Um NoSQL Store DynamoDB com os valores padrão para os episódios, e um Cache Redis (2 GB) na frente dele, que o App Server também grava quando salva um turno.
