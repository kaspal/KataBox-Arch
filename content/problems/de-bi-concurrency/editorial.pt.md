# Solução comentada

## Para onde vai a carga

Um warehouse não roda consultas uma por uma: cada cluster tem 8 slots, e toda consulta segura um slot até terminar. Mas os slots dividem a taxa de varredura do cluster: um cluster varre 1 GB/s no total, não importa quantas consultas rodem nele ao mesmo tempo, e uma única consulta nunca varre mais rápido que isso. Então a questão é quantos GB chegam por segundo, e quantos GB por segundo os clusters conseguem varrer.

Uma consulta ad hoc leva os 300 ms de overhead mais 0,1 GB a 1 GB/s: cerca de 0,4 s enquanto o warehouse tem taxa de varredura sobrando. Só 5% repetem uma consulta anterior, então o Cache de resultados responde poucas delas e o resto varre. Em uma hora normal, 12 consultas por segundo trazem cerca de 12 × 0,095 ≈ 1,14 GB/s. Um cluster varre 1 GB/s, então ele já fica para trás; dois dão conta.

Às 9 da manhã, chegam quatro vezes mais: cerca de 4,6 GB/s. Quando os GB que chegam superam a taxa de varredura, a fila cresce a cada segundo, e cada analista espera por todos que estão na frente. Cache não ajuda aqui, porque as consultas são todas diferentes. Só mais clusters ajudam.

Uma consulta de exploração varre 60 GB. Em um warehouse compartilhado com 5 clusters, uma só delas coloca 12 s de varredura na frente de toda consulta de analista atrás dela. Quando a equipe de ciência de dados começa a explorar, chegam cerca de 0,48 delas por segundo: 0,48 × 60 ≈ 29 GB/s, muito mais que os 1,1 GB/s dos analistas. Em um warehouse que os analistas compartilham, essa taxa de varredura some para eles.

## O design de referência

O Client tem um Timeout de 120.000 ms. O App Server (2 instâncias Go) roda as consultas dos analistas em um Data Warehouse Snowflake com 5 instâncias: 5 GB/s. O Microservice (2 instâncias) roda as consultas dos notebooks em um segundo Data Warehouse Snowflake com 32 instâncias: 32 GB/s. Os dois mantêm a Concorrência por instância em 8 e o Suspender automaticamente após em 60 s.

Em uma hora normal custa cerca de US$ 7.580 por mês: US$ 140 pelos App Servers, US$ 140 pelo Microservice, US$ 7.300 pelo warehouse dos analistas e US$ 0 pelo warehouse dos notebooks. Essa hora não tem nenhuma consulta de exploração, então o segundo warehouse ficou suspenso e não cobrou nada. O p95 é de cerca de 417 ms, sem erros.

"9 da manhã: quatro vezes as consultas por 40 s" traz cerca de 4,6 GB/s ao warehouse dos analistas: 5 GB/s os varrem a cerca de 91%. O p95 é de cerca de 632 ms, sem erros. Com 4 instâncias, o mesmo pico chega a um p95 de cerca de 6,2 s; com 2, cerca de 50 s.

"A equipe de ciência de dados começa a explorar o histórico inteiro" manda cerca de 29 GB/s de exploração ao warehouse dos notebooks, que varre 32 GB/s, então ele dá conta e toda consulta de exploração termina bem dentro do timeout de 120 s. O warehouse dos analistas não as vê: o p95 fica em cerca de 417 ms, sem erros. As consultas de exploração levam cerca de 60 s cada, mas são menos de 4% das consultas, então ficam acima do p95.

O orçamento é avaliado em uma hora normal. Enquanto o warehouse dos notebooks trabalha, ele cobra como qualquer outro: nos testes ocultos o ritmo mensal do mesmo design marca cerca de US$ 43.400 e US$ 53.900 (uma única consulta de exploração também chega durante o pico). A suspensão automática é o que faz disso um custo só das horas movimentadas.

Por que não um único warehouse compartilhado com mais clusters? Cada varredura de 60 GB segura as consultas dos analistas atrás dela. Com 5 instâncias, até o pico reprova (p95 de cerca de 12,3 s), porque a consulta de exploração avulsa do pico cai nele. Com 10 instâncias, o teste de exploração recusa cerca de 31,9% das consultas; com 36 instâncias, custa cerca de US$ 52.840 e o teste de exploração ainda chega a um p95 de cerca de 8,1 s. Os analistas mantêm um warehouse compartilhado ocupado o dia todo, então todos os seus clusters cobram o dia todo, enquanto um warehouse separado para os notebooks só cobra enquanto eles exploram.

Para o desafio de custo, os designs baratos da busca trocam o warehouse dos analistas por outro produto, o que o enunciado não permite (a empresa roda Snowflake), então este problema não tem desafio.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum liga tanto o App Server quanto o Microservice a um único Data Warehouse Snowflake com 1 instância. Custa cerca de US$ 1.740 e já reprova em "Uma hora normal de trabalho": cerca de 1,14 GB/s chegam a um cluster que varre 1 GB/s, a fila cresce a hora inteira, e o p95 chega a cerca de 11,4 s.

Às 9 da manhã chegam cerca de 4,6 GB/s a 1 GB/s. A fila enche nos primeiros segundos do pico e o warehouse recusa o que não cabe: cerca de 68,5% das consultas falham, com um p95 de cerca de 88 s.

Quando os notebooks começam a explorar, cada consulta de exploração coloca um minuto de varredura na frente de todo mundo. As consultas dos analistas esperam atrás delas, a fila enche, e o warehouse recusa o que não cabe: cerca de 97,6% das consultas falham, com um p95 de cerca de 61 s.

A questão é esta: a capacidade de um warehouse são os GB que ele varre por segundo, clusters × taxa de varredura, e você o dimensiona para o pico, não para a média. E uma carga que varre o histórico inteiro não deve ficar junto de uma que precisa de respostas em segundos: dê a ela um warehouse próprio, e deixe a suspensão automática torná-lo barato.

## O que o simulador deixa de fora

Warehouses multi-cluster reais adicionam e removem clusters conforme a fila cresce e diminui (entre um mínimo e um máximo); aqui os clusters são fixos, e o card cobra todos eles enquanto qualquer consulta roda. Retomar um warehouse suspenso leva alguns segundos na vida real; aqui é instantâneo. Aqui as consultas de um cluster dividem só a taxa de varredura dele, por ordem de chegada; consultas reais também dividem CPU e memória, e um escalonador as intercala. Um tamanho de warehouse maior (uma Taxa de varredura por consulta mais rápida) custa tanto quanto os clusters que substitui, e é por isso que o enunciado fixa o tamanho. Timeouts de fila, regras de roteamento por usuário e a correção dos próprios dados não são simulados: separar as cargas é desenhado como ligações. O preço do Snowflake é o valor didático do registro (US$ 2 por crédito), e o tempo está em escala reduzida: o pico dura 40 s e a exploração 2 minutos.

## Coisas para testar

- Defina o warehouse dos analistas com 2 instâncias e rode o pico das 9 da manhã. Observe a fila crescer segundo a segundo.
- Ligue o Microservice ao warehouse dos analistas, com 10 instâncias, e rode o teste de exploração.
- Defina a Concorrência por instância da primeira tentativa como 32 e rode "Uma hora normal de trabalho". Por que não ajuda?
