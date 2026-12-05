# Solução comentada

## Para onde vai a carga

Os bytes são a parte fácil. Cada cartão de nó de dados (MinIO aqui) tem cerca de 1.000 vagas de requisição e responde em cerca de 50 ms, então dois cartões recebem as 5.400 leituras e escritas de um dia normal com cerca de 16% de ocupação cada.

O índice de chaves é a parte difícil, porque toda requisição passa por ele. Uma leitura procura uma chave uma vez, uma verificação de metadados uma vez, e uma escrita duas vezes (reservar, depois fazer o commit). Em um dia normal, são 3.600 + 600 + 2 × 1.800 = 7.800 operações de índice por segundo.

O teste oculto, "Um cliente inunda um único bucket", dura 60 segundos com 5 vezes as escritas: 9.000 escritas por segundo, então 18.000 escritas no índice mais 4.200 leituras do índice, cerca de 22.200 operações de índice por segundo. Ele também deixa a popularidade mais concentrada (Zipf 1,0 em vez de 0,8): os objetos do bucket inundado são as chaves mais movimentadas. A maior parte da carga nova são escritas, e em um banco SQL toda escrita vai para o único primário.

## O design de referência

Um AWS ALB distribui as requisições pelo front-end de armazenamento (Go, 20 instâncias). O front-end mantém o índice de chaves no Cassandra com 6 partições e os bytes em dois cartões de nós de dados MinIO.

O índice é particionado por um hash da chave completa do objeto. Assim, mesmo quando um bucket recebe a maioria das escritas, os objetos dele caem nas 6 partições, e cada partição recebe cerca de um sexto da carga. Uma partição ainda guarda chaves inteiras, então os objetos mais movimentados se amontoam na partição que é dona deles; é por isso que a referência mantém folga em vez de rodar as partições quase cheias.

Custa cerca de US$ 3.065 por mês: Cassandra US$ 1.500, o front-end US$ 1.400, os nós de dados US$ 140 e o ALB US$ 25. "Um dia normal" passa sem erros e com p95 de cerca de 146,0 ms (definido pelos nós de dados, não pelo índice). O Cassandra fica cerca de 15% ocupado, o front-end cerca de 32%.

"Um cliente inunda um único bucket" passa sem erros e com p95 de cerca de 151,9 ms. O Cassandra fica em média cerca de 42% ocupado, o front-end cerca de 75% e cada cartão de nó de dados cerca de 38%.

Estas props diferem dos padrões:
- **Partições do Cassandra 6** (padrão 4). Com 4, a inundação ainda passa, mas o Cassandra fica em média cerca de 63% ocupado, e a partição que guarda as chaves mais movimentadas fica mais quente que isso. Com 2, falha com cerca de 24,6% de erros.
- **Instâncias de front-end 20** (padrão 2). Cada requisição segura uma vaga de front-end enquanto o índice e um nó de dados respondem, cerca de 60 ms para uma leitura ou escrita. A inundação traz cerca de 13.200 requisições por segundo, então precisa de várias centenas de vagas ocupadas ao mesmo tempo; 20 instâncias Go têm 1.280.

Um índice SQL com shards funciona pelo mesmo motivo. PostgreSQL com 4 shards (cerca de US$ 2.605 por mês para o design inteiro) passa na inundação com o índice cerca de 36% ocupado. A ideia é o particionamento, não o produto.

## Por que a primeira tentativa falha

O primeiro design óbvio é a mesma porta de entrada, front-end e nós de dados, com o índice de chaves em um único banco PostgreSQL. Custa cerca de US$ 1.825 por mês e passa em "Um dia normal" com p95 de cerca de 151,9 ms. O PostgreSQL já fica cerca de 50% ocupado.

A inundação o quebra. 22.200 operações de índice por segundo encontram um único banco com 100 conexões e cerca de 5 ms por operação. O PostgreSQL fica 100% ocupado e descarta requisições, e cerca de 35,3% de todas as requisições falham. Não há nada de errado com os nós de dados: eles ficam cerca de 29% ocupados.

Réplicas de leitura não o salvam. Com duas réplicas (cerca de US$ 2.345 por mês), as leituras saem do primário, mas as 18.000 escritas por segundo continuam indo todas para ele: o primário fica 100% ocupado, o front-end fica sem vagas esperando por ele, e cerca de 18,7% das requisições falham.

O DynamoDB também é um armazenamento particionado, mas falha de outro jeito. Com 32 partições, o preço por requisição dele leva o design a cerca de US$ 8.887 por mês, acima do orçamento, e a inundação ainda falha com cerca de 19,0% de erros: uma partição do DynamoDB recebe cerca de 900 escritas por segundo neste modelo, e as chaves mais movimentadas do bucket inundado precisam de mais do que uma partição consegue dar.

A lição é esta: um armazenamento de objetos é um índice de chaves com bytes anexados. Toda requisição passa pelo índice, então o índice, não os discos, define o limite, e uma rajada de escritas de um tenant precisa se espalhar por muitas máquinas.

## O que o simulador deixa de fora

Armazenamentos de objetos reais mantêm o índice ordenado por chave para que listar um prefixo seja barato, o que coloca um prefixo quente em um único intervalo; eles detectam intervalos quentes e os dividem, o que leva minutos. O simulador faz o hash das chaves sobre as partições, como faria um índice particionado por hash, então listar um bucket não é modelado (isso exigiria espalhar a consulta por todas as partições). O tamanho dos bytes e a rede também não são modelados: uma escrita grande leva o mesmo tempo que uma pequena. Replicar os bytes em vários nós de dados para durabilidade, e fazer a coleta de lixo de escritas que reservaram uma chave mas nunca fizeram commit, ficam de fora.

## Coisas para testar

- Defina as partições do Cassandra da referência em 2 e execute o teste oculto.
- Troque o índice por PostgreSQL com duas réplicas de leitura. Qual cartão fica cheio, e por que as réplicas não ajudam?
- Tente PostgreSQL com 4 shards em vez de Cassandra. Compare o custo e a parcela de ocupação.
