# Solução comentada

## Para onde vai o tempo

Chegam 600 buscas por segundo no pico. O cache responde às populares, e o resto vai para o que quer que rode a busca. No SQL Database, uma busca `LIKE '%word%'` lê todas as linhas, cerca de 200 ms na mediana; em um Search Index a mesma busca leva cerca de 20 ms, porque as palavras foram indexadas com antecedência.

Esse fator de dez é o problema inteiro. Um card de PostgreSQL tem 100 conexões. A 200 ms por busca, ele termina no máximo cerca de 500 buscas por segundo, e só se todas as conexões estiverem ocupadas o tempo todo. Um card de Elasticsearch tem 26 threads de busca (2 shards de 13), e a 20 ms cada ele termina cerca de 1.300 por segundo por um preço parecido.

Em uma noite normal, o cache mantém buscas suficientes longe do banco de dados para que qualquer uma das escolhas funcione. Em um domingo à noite, chega o triplo de buscas, e as pessoas procuram pratos novos: as buscas se espalham por muito mais palavras, o cache tem menos delas, e a maioria passa direto.

## O design de referência

Um AWS ALB envia as buscas a 2 App Servers Go. Eles leem os resultados em cache-aside de um Cache Redis (2 GB, TTL de 300 s), e em caso de falha de cache buscam em um card de Search Index Elasticsearch, unido por uma aresta Replicate a um segundo card de Elasticsearch. Todos os cards estão nos valores padrão. Custa cerca de US$ 689 por mês: US$ 500 pelos dois cards de Elasticsearch, US$ 140 pelos App Servers, US$ 25 pelo ALB e US$ 24 pelo Redis. As receitas continuam no PostgreSQL, onde o trabalho noturno as lê; esse banco de dados não está no caminho da busca, então não faz parte do design.

Em "Uma noite normal" o p95 é de cerca de 45 ms, sem erros. Cada card de Elasticsearch fica cerca de 7% ocupado.

"Um nó de busca cai" derruba o primeiro card de Elasticsearch aos 20 s. Durante os poucos segundos até os health checks perceberem, algumas buscas ainda são enviadas a ele e falham; depois toda falha de cache vai para a réplica. Cerca de 0,44% das requisições falham, abaixo dos 2% que o teste permite, e o p95 fica em cerca de 45 ms.

"Domingo à noite: o triplo de buscas, por pratos novos" triplica as buscas a partir dos 20 s, por 30 s, e achata a popularidade delas de Zipf 1,0 para 0,7 durante o teste inteiro. O p95 sobe para cerca de 55 ms, sem erros, e cada card de Elasticsearch fica cerca de 27% ocupado.

Por que dois cards de Elasticsearch: um card não tem cópia em que se apoiar. Sem a réplica, a perda do nó faz falhar cerca de 18,6% das requisições: toda busca que o cache não consegue responder, dos 20 s até o fim. O segundo card também dobra as threads de busca, que o pico de domingo usa.

Por que o cache: não é ele que faz o design passar. Sem ele, o design custa cerca de US$ 665 e ainda passa nos três testes, mas a perda do nó dá cerca de 1,67% de erros, perto do limite de 2%, porque toda busca chega ao índice. Por US$ 24 por mês, o cache responde às buscas populares sem tocar no índice.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum busca onde as receitas já estão: um AWS ALB, 2 App Servers Go, um Cache Redis e o banco de dados PostgreSQL rodando `LIKE '%word%'`. Custa cerca de US$ 449 e passa nos dois testes visíveis. Em uma noite normal o p95 é de cerca de 363 ms, e o banco de dados fica cerca de 38% ocupado.

No domingo à noite o banco de dados desaba. As buscas que falham no cache ocupam cada uma uma conexão por cerca de 200 ms, o banco de dados fica cerca de 92% ocupado durante o teste, a sua fila enche, e os App Servers esperam por ele até os seus próprios slots acabarem. Cerca de 42,6% de todas as requisições falham, e o p95 chega a cerca de 1,8 s.

Mais bancos de dados são uma saída cara. Com um primário e uma réplica (leituras espalhadas pelos dois) e 4 App Servers, o custo é de cerca de US$ 849 e o pico ainda falha, com cerca de 7,6% de erros. Com um terceiro card de PostgreSQL passa, por cerca de US$ 1.109 por mês, acima do orçamento, e cada card ainda lê todo o texto das receitas em cada busca.

A questão é esta: uma busca por uma palavra em qualquer lugar do texto é uma leitura completa em um banco de dados, toda vez. Um índice de busca faz essa leitura uma vez, quando constrói o índice, então cada busca custa uma fração do tempo. E um índice é um nó como qualquer outro: dê a ele uma réplica para que perder um não pare a caixa de busca.

## O que o simulador deixa de fora

Relevância, ranqueamento, stemming e tolerância a erros de digitação não são simulados: uma busca é só uma chamada de 20 ms que devolve 8 KB. O custo de uma varredura `LIKE` é modelado como um tempo fixo por busca; uma real cresce com a tabela. Manter o índice atualizado (o trabalho noturno, ou change data capture como em Busca em um marketplace) não faz parte deste problema. Um cluster Elasticsearch real coloca réplicas de shards em outros nós sozinho; aqui uma réplica é um segundo card unido por uma aresta Replicate, e a configuração de réplicas do card é só uma anotação. A busca de texto completo do próprio PostgreSQL (`tsvector` com um índice GIN) também evitaria a varredura; o simulador não tem como distingui-la de uma varredura `LIKE`, então este problema usa um Search Index.

## Coisas para testar

- Remova o segundo card de Elasticsearch e rode "Um nó de busca cai".
- Remova o Cache Redis e rode "Um nó de busca cai" de novo. Compare os erros.
- Na primeira tentativa, adicione réplicas de PostgreSQL uma de cada vez até o pico de domingo passar. Compare o custo com a referência.
