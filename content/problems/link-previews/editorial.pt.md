# Solução comentada

## Para onde vão os slots

1.000 links por segundo são publicados no pico. Um App Server ocupa um slot para cada busca até o site responder. Os sites respondem em cerca de 200 ms na mediana, mas a cauda lenta puxa a média para cima, então se toda publicação buscasse o seu site, algumas centenas de slots estariam ocupados a qualquer momento. Um App Server Go tem 64 slots.

Quando os sites travam, cada busca leva cerca de 4 segundos a mais. Se toda publicação ainda buscasse o seu site, cerca de 4.000 slots estariam ocupados ao mesmo tempo. Nenhuma camada de App Servers dentro deste orçamento tem tantos, e quando os slots enchem, toda requisição fica na fila ou é descartada, incluindo as que nunca precisaram de um site.

Então dois números importam: quantas publicações chegam a um site, e por quanto tempo cada uma pode ocupar um slot.

## O design de referência

Um AWS ALB envia as publicações a 4 App Servers Go com timeout da chamada de 600 ms. Eles leem as prévias em cache-aside de um Cache Redis de 2 GB (o padrão) com TTL de 3.600 s. Em caso de falha de cache, o App Server busca o site, e a resposta preenche o cache. Isso custa cerca de US$ 329 por mês: US$ 280 pelos App Servers, US$ 25 pelo ALB e US$ 24 pelo Redis.

O cache faz a maior parte do trabalho. Links populares são publicados várias e várias vezes, então a maioria das publicações é respondida pelo Redis e nunca sai dos seus servidores. 2 GB guardam cerca de um milhão de prévias de 2 KB, metade dos 2 milhões de links, e a metade que não cabe são os links raramente publicados. O TTL sobe do padrão de 300 s para 3.600 s porque o enunciado diz que uma prévia de uma hora atrás não tem problema: um TTL maior significa menos buscas. Com um TTL de 300 s o design ainda passa, mas o p95 de uma tarde movimentada vai de cerca de 149 ms para cerca de 356 ms, porque mais publicações falham no cache.

O timeout da chamada é o que protege os App Servers. Uma busca que leva mais de 600 ms é abandonada: o slot é liberado e a mensagem aparece com um link simples. Isso não é um erro, porque a prévia é opcional. 600 ms fica bem acima da mediana de 200 ms dos sites, então em um dia normal só a cauda mais lenta das buscas é cortada.

Em "Uma tarde movimentada" o p95 é de cerca de 148,9 ms sem erros, e os App Servers ficam cerca de 10% ocupados. "Os sites dos links travam por 30 s" soma 4 segundos a cada chamada aos sites a partir dos 20 segundos, por 30 segundos. As falhas de cache agora terminam todas no timeout de 600 ms, sem prévia. O p95 é de cerca de 328,9 ms, sem erros, e os App Servers ficam cerca de 15% ocupados.

Para o desafio de custo, um design de prova fica em 31% do custo da referência, abaixo da meta de 50%. Ele mantém a mesma forma, o timeout da chamada e o TTL, com 1 App Server e um cache de 0,5 GB. Com o cache e o timeout no lugar, sobra muito pouco trabalho para os App Servers; os 4 da referência deixam folga para uma tarde mais movimentada que o pico declarado.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum envia toda publicação direto ao site: um AWS ALB e 6 App Servers Go, sem cache e sem timeout da chamada. Custa cerca de US$ 445 e passa em "Uma tarde movimentada", mas por pouco: o p95 é de cerca de 834 ms contra o limite de 1.000 ms, e os App Servers ficam cerca de 76% ocupados, tudo isso esperando sites.

"Os sites dos links travam por 30 s" a quebra. Toda publicação agora ocupa um slot por mais de 4 segundos, os 384 slots enchem, e as publicações novas são descartadas. Cerca de 44,9% das requisições falham, e o p95 é de cerca de 4.231 ms. A maioria das publicações que falharam teria ficado bem sem prévia; elas falharam porque esperaram atrás de um site que não respondia.

Cada correção sozinha não basta:
- Adicionar o cache da referência sem timeout da chamada também falha: cerca de 3,85% de erros e um p95 de cerca de 2.074 ms durante o travamento. O cache corta as buscas, mas cada uma que sobra ainda ocupa o seu slot por mais de 4 segundos.
- Um timeout da chamada sem cache só passa no travamento com cerca de 14 App Servers, e isso custa cerca de US$ 1.005, o dobro do orçamento.

A questão é esta: uma chamada ao servidor de outra pessoa ocupa a sua capacidade pelo tempo que ela quiser levar. Guarde em cache o que você já buscou, para que poucas chamadas saiam, e ponha um prazo nas chamadas que saem, para que um site lento custe uma prévia a você, não os seus servidores.

## O que o simulador deixa de fora

Aqui todos os sites dos links são um único provedor, então "os sites travam" deixa todos os sites lentos ao mesmo tempo; na vida real, um único site lento é mais comum, e ele prejudica da mesma forma quando o seu link é popular. Unfurlers reais também limitam o tamanho da página que baixam, seguem redirecionamentos e mantêm um cache negativo curto para sites que falharam, para não tentar de novo um site morto a cada publicação. Servir uma prévia expirada quando uma busca falha também é possível ("Servir dados antigos em caso de erro por" de um cache), mas aqui uma prévia ausente já é aceitável, então o teste não consegue ver a diferença. Buscar páginas não tem preço no simulador.

## Coisas para testar

- Remova o timeout da chamada da referência e rode "Os sites dos links travam por 30 s". Observe quão ocupados os App Servers ficam.
- Volte o TTL do cache para 300 s e rode "Uma tarde movimentada". Compare o p95 com um TTL de 3.600 s.
- Remova o cache e aumente os App Servers até o travamento passar. Compare o custo com o orçamento.
