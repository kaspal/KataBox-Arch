# Solução comentada

## Para onde vai a carga

30 lotes por segundo é pouco para um App Server. O trabalho está no warehouse: uma carga leva cerca de 0,3 s, e uma instância Snowflake roda 8 ao mesmo tempo, então uma instância carrega cerca de 8 ÷ 0,3 ≈ 27 lotes por segundo. Duas instâncias (cerca de 53 por segundo) levam uma hora movimentada com cerca de 60% de ocupação.

A queda muda a pergunta. Por 60 s nada pode ser carregado. O que chega nesse minuto ou falha ou espera em algum lugar: 30 × 60 = 1.800 lotes em uma hora movimentada, 45 × 60 = 2.700 no pico. Gravados direto pelo App Server, eles falham. Publicados em um Stream, eles esperam: uma carga que falha é tentada de novo, e o registro fica no Stream até entrar.

Esperar é só metade da história. Quando o Snowflake volta, a fila acumulada é esvaziada pela capacidade que sobra depois do tráfego ao vivo, não pela capacidade total, porque lotes novos continuam chegando:

tempo de esvaziamento = fila acumulada ÷ (taxa de recuperação − taxa ao vivo)

No pico, com 2 instâncias: 2.700 ÷ (53 − 45) ≈ 340 s, quase seis minutos de painéis desatualizados depois de uma queda de um minuto. Com 3 instâncias (80 por segundo): 2.700 ÷ 35 ≈ 77 s. Com 4 (107 por segundo): 2.700 ÷ 62 ≈ 44 s, dentro dos 50 s que o limite de recuperação permite (na vida real, uma queda de uma hora e uma recuperação de cerca de uma hora; aqui em escala reduzida). A taxa de recuperação precisa superar a taxa ao vivo com folga suficiente, não apenas superá-la.

As novas tentativas acrescentam um atraso próprio. Durante a queda, a carga de cada registro falha de novo e de novo, e a espera dele dobra a cada vez até 32 s. Quando o Snowflake volta, os registros mais antigos voltam ao longo dos 32 s seguintes, então mesmo com capacidade ilimitada os últimos lotes da fila acumulada entram cerca de 32 s depois da volta.

## O design de referência

Um AWS ALB manda os lotes para 2 App Servers Go, que publicam cada um em um Stream Apache Kafka com 48 partições e respondem ao coletor na hora. O Kafka Connect, 3 instâncias com concorrência de 16 (48 slots), consome o Stream e carrega cada lote no Snowflake, com 4 instâncias (32 cargas ao mesmo tempo). As partições e os slots do conector ficam acima dos 32 do warehouse, porque um registro também passa tempo no conector: com só 32 partições, as partições viram o limite, e lotes antigos continuam chegando até os 131 s, além do limite.

Isso custa cerca de US$ 6.368 por mês: US$ 5.840 pelo Snowflake (US$ 1.460 por instância), US$ 210 pelo Kafka Connect, US$ 153 pelo Kafka, US$ 140 pelos App Servers e US$ 25 pelo ALB. A quarta instância Snowflake é o preço da recuperação.

Em um dia normal, o frescor p95 é de cerca de 0,74 s, o Snowflake fica cerca de 30% ocupado e o Kafka Connect cerca de 23%.

"O warehouse fica fora do ar por 60 s" derruba o Snowflake dos 20 s aos 80 s com 30 lotes por segundo, em uma execução de 2.400 s. Nenhum lote é recusado ou perdido. Cerca de 1.800 lotes esperam no Stream, os últimos entram por volta dos 112 s (a espera de 32 s das novas tentativas), e o p95 no teste inteiro é de cerca de 0,89 s: os lotes da queda são uma parte pequena de 40 minutos.

"O warehouse fica fora do ar por 60 s no pico da noite: 1,5 vez os eventos" faz o mesmo com 45 por segundo. Cerca de 2.700 lotes esperam; o último segundo em que os lotes que chegavam tinham esperado mais de um minuto é o 123 s, e a partir dos 126 s eles chegam de novo em menos de 10 s. O limite de recuperação começa aos 130 s, então ele passa, e o p95 no teste inteiro é de cerca de 1,17 s.

Para o desafio de custo, a busca não encontrou nenhum design abaixo de 80% do custo da referência que passe em todos os testes (o melhor foi 99%), então este problema não tem desafio. A recuperação precisa de cerca de 99 cargas por segundo no pico, e só 4 instâncias Snowflake dão isso.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum faz cada App Server carregar o seu lote direto no Snowflake, com 2 instâncias. Custa cerca de US$ 3.085 e passa em "Um dia normal" com um p95 de cerca de 0,67 s, o Snowflake cerca de 59% ocupado.

Quando o Snowflake cai, toda carga falha na hora, e nada segura o lote: o coletor recebe um erro. Durante 60 s dos 2.400, todo lote falha, cerca de 2,5% deles, contra um limite de 0,1%. O teste do pico falha da mesma forma, com 2,5%. O warehouse voltou bem; os lotes enviados enquanto ele estava fora foram recusados.

A tentativa seguinte acrescenta um Stream (24 partições) e o Kafka Connect (2 instâncias de 12 slots), mas mantém 2 instâncias Snowflake, dimensionadas para a hora movimentada. Custa cerca de US$ 3.378. Em uma hora movimentada, ela falha por pouco na queda: 1.800 lotes se esvaziam a 53 − 30 = 23 por segundo, em cerca de 78 s, e esse esvaziamento lento eleva o p95 dos 40 minutos inteiros para cerca de 10,7 s, um pouco acima do limite de 10 s. No pico ela falha: a capacidade de sobra é de 53 − 45 = 8 por segundo, os 2.700 lotes precisam de cerca de 340 s, e os lotes que chegavam ainda tinham esperado mais de um minuto até os 167 s e mais de 50 s até cerca de 226 s. Nada se perde, mas os painéis ficam minutos atrasados. Com 3 instâncias (US$ 4.908), o esvaziamento leva cerca de 77 s, e lotes que esperaram mais de um minuto continuam chegando até os 138 s, além do limite de 130 s.

A lição é esta: um buffer transforma uma queda em um atraso, e a capacidade de sobra decide quanto tempo o atraso dura. Dimensione a recuperação para o pico, com folga suficiente acima da taxa ao vivo para que a fila acumulada de uma queda inteira se esvazie no tempo que você pode pagar.

## O que o simulador deixa de fora

Cada lote é uma carga de cerca de 0,3 s. Pipelines reais ajustam o tamanho do lote e o número de arquivos por carga (Snowpipe, COPY, o buffer de um sink connector), e lotes maiores durante uma recuperação carregam mais rápido por evento; isso não é modelado. As instâncias Snowflake são fixas aqui: um warehouse multi-cluster real pode acrescentar clusters enquanto durar a fila acumulada e removê-los depois, o que torna a capacidade de recuperação mais barata do que pagar por ela o mês todo. Aumentar a Concorrência por instância não deixa as cargas mais lentas aqui, enquanto cargas reais em um cluster dividem a computação dele; é por isso que o enunciado a fixa em 8. A espera das novas tentativas (1 s dobrando até 32 s) é a do simulador; as configurações próprias de novas tentativas e de tolerância a erros do Kafka Connect, os offsets, os rebalanceamentos e os tópicos de mensagens mortas não são simulados. Duplicatas de uma carga tentada de novo depois de ter de fato dado certo, mudanças de esquema e a correção dos dados em si não são simuladas. O tempo está em escala reduzida: a queda dura 60 s e a janela de recuperação 50 s. O preço do Kafka Connect é um preço didático, não uma cotação.

## Coisas para experimentar

- Defina o Snowflake com 3 instâncias, execute a queda no pico e compare quando os lotes antigos param de chegar com os 77 s que a fórmula de esvaziamento dá.
- Defina o Snowflake com 6 instâncias. Os lotes antigos ainda chegam até cerca de 114 s: a maior parte disso é a espera das novas tentativas, não o warehouse.
- Defina o Stream com 32 partições e mantenha 4 instâncias Snowflake. Qual card é o limite agora?
