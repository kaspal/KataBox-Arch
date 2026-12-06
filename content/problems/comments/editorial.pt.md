# Solução comentada

## Para onde vai a carga

A 6.000 requisições por segundo, cerca de 5.760 são leituras e cerca de 240 são comentários novos. Em uma noite normal a popularidade é um Zipf de 0,9 sobre 100.000 threads: as threads populares recebem mais, mas as leituras ainda se espalham por muitas chaves. Quase qualquer armazenamento dá conta disso.

O teste viral muda a forma, não só o tamanho. O tráfego triplica para 18.000 requisições por segundo, e a popularidade se concentra em um Zipf de 1,4. Com essa assimetria, só a thread do topo recebe cerca de um terço de tudo (1/ζ(1,4) ≈ 32%): cerca de 5.800 requisições por segundo para uma chave. Um armazenamento particionado coloca uma chave em uma partição, então toda essa carga cai em uma máquina, não importa o número de partições.

## O design de referência

Um AWS ALB distribui o tráfego por 4 App Servers Go. Eles leem de um Cache Redis de 4 GB com TTL de 300 s, e em caso de falha de cache leem o Cassandra com 1 partição. Um comentário novo é gravado no Cassandra, depois o App Server atualiza a entrada dessa thread no cache. Isso custa cerca de US$ 604 por mês: US$ 280 pelos App Servers, US$ 250 pelo Cassandra, US$ 49 pelo Redis e US$ 25 pelo ALB. Uma noite normal tem um p95 de cerca de 18,6 ms, nenhum erro e 0,09% de leituras desatualizadas. O Cassandra fica só cerca de 4% ocupado: ele vê as falhas de cache e os comentários, não as leituras.

"Uma thread viraliza" triplica o tráfego a partir dos 15 segundos, por 30 segundos, com uma popularidade Zipf de 1,4. O Redis responde à thread quente da memória, então o p95 fica em cerca de 18,6 ms sem erros. As leituras desatualizadas sobem para 6,65%: a thread quente recebe comentários novos a cada segundo, e uma leitura pode cair entre a escrita no Cassandra e a atualização do cache. Aqui isso não é problema; um comentário que aparece um pouco atrasado não faz mal.

"O cache é esvaziado em uma noite movimentada" dobra o tráfego com uma popularidade Zipf de 1,2 e esvazia o cache aos 20 segundos. As threads quentes falham uma vez e voltam ao cache em milissegundos, e o Cassandra, normalmente 4% ocupado, tem espaço para as falhas de cache frias que vêm depois. O p95 é de cerca de 19,0 ms, sem erros.

Não há desafio de custo para este problema. O melhor design mais barato encontrado ainda custou cerca de 82% da referência, acima da meta de 80%: o Cache Redis que carrega a lição já é uma parte pequena da conta.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma borda e os mesmos App Servers sem cache, e o Cassandra com 2 partições, dimensionado para uma noite normal: cada partição fica cerca de 34% ocupada. Custa cerca de US$ 805, mais que a referência, e passa em "Uma noite normal" com um p95 de cerca de 22,7 ms.

O teste viral a quebra: cerca de 3,6% das requisições são descartadas, e o p95 sobe para cerca de 62 ms, acima do limite de 60 ms. A thread viral vive em uma partição, porque a chave decide a partição. Essa partição recebe as ~5.800 requisições por segundo da thread mais metade de todo o resto, cerca de 12.000 por segundo, enquanto a outra partição recebe cerca de 6.000. O teste de esvaziamento passa, já que não há cache para esvaziar.

Mais partições ajudam aqui, a um preço. A thread viral continua tendo uma única casa, mas menos outras threads a dividem. Com 4 partições, essa casa recebe as ~5.800 requisições por segundo da thread mais um quarto de todo o resto, e cabe: no teste viral os erros caem para cerca de 0,03% e o p95 para cerca de 23 ms. Mas o Cassandra agora custa US$ 1.000, e o design cerca de US$ 1.305 por mês, acima do orçamento de US$ 1.200 e mais do que o dobro da referência. Nem toda contagem funciona: com 3 partições esta execução descartou cerca de 9% das requisições.

A questão é esta: particionar nunca divide uma única chave. Só afasta as outras chaves dela, e você paga por cada partição. Se uma thread sozinha fosse mais do que uma partição aguenta, nenhum número de partições ajudaria. Um cache absorve a chave quente no lugar disso, porque um nó Redis a responde da memória, e o armazenamento só vê as falhas de cache. É por isso que o design com cache também é o mais barato.

## O que o simulador deixa de fora

Réplicas e níveis de consistência do Cassandra não são simulados: replication_factor e consistency não têm efeito na execução. Regras reais de partição quente, como a capacidade adaptativa do DynamoDB, também não são simuladas. A ordem dos comentários e a paginação ficam de fora: cada leitura é uma chave. A memória do cache por thread é só o tamanho do seu valor, e os App Servers não têm caches locais próprios.

## Coisas para testar

- Remova o Cache Redis, suba o Cassandra para 4 partições e rode o teste viral. Compare os erros e a conta com a referência.
- Reduza o TTL do cache para 10 s e rode o teste visível. Compare quão ocupado o Cassandra fica com a referência.
- Corte a memória do cache pela metade algumas vezes, rodando o teste de esvaziamento depois de cada passo. Observe a taxa de acerto e quão ocupado o Cassandra fica.
