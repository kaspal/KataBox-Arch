# Solução comentada

## Para onde vai a carga

12 alterações por segundo é muito pouco para o PostgreSQL. A parte difícil é a outra ponta: o warehouse grava cada alteração separadamente, em cerca de 300 ms na mediana e um pouco mais na média (cerca de 0,34 s, por causa da cauda lenta). Uma alteração que espera sua escrita mantém algo ocupado o tempo todo, então o número de escritas em andamento é a taxa vezes o tempo de escrita: 12 × 0,34 ≈ 4 em um dia normal.

Os testes ocultos aumentam esse número de duas formas. A venda relâmpago triplica a taxa: 36 × 0,34 ≈ 12 escritas em andamento. O warehouse lento faz cada escrita levar cerca de 1,84 s: 12 × 1,84 ≈ 22 escritas em andamento, na taxa normal.

Três cards limitam as escritas em andamento, e o menor limite vence:
- o Stream entrega um registro por partição de cada vez, então as partições são um limite;
- o Stream Processor mantém um slot (instâncias × concorrência) durante toda a escrita;
- o Data Warehouse executa 8 escritas por instância (sua concorrência).

O que o pipeline move em um segundo é esse menor limite dividido pelo tempo de escrita. Quando as alterações chegam mais rápido, o Stream as mantém em ordem e nada se perde, mas cada uma espera mais, e o limite de atualidade de 15 s (5 minutos na vida real, em escala reduzida para os testes curtos do simulador) é o quanto essa espera pode crescer.

A captura de dados de alteração é o que torna isso possível, para começar. Uma exportação que lê a tabela de pedidos a cada hora, ou toda noite, deixaria o warehouse até esse intervalo atrasado e leria a tabela inteira do banco de dados da loja a cada vez. O log de alterações já tem cada alteração confirmada, em ordem, no momento em que acontece.

## O design de referência

Um AWS ALB envia o tráfego para 2 App Servers em Go, que gravam cada alteração no PostgreSQL. O PostgreSQL é ligado com uma aresta Publish (captura de dados de alteração) a um Stream Apache Kafka com 24 partições. O Apache Flink, 2 instâncias com concorrência de 12 (24 slots), consome o Stream e grava cada alteração no Snowflake, com 3 instâncias (24 escritas de uma vez). Os três limites são iguais, em 24 escritas em andamento.

Isso custa cerca de US$ 5.378 por mês: US$ 4.380 para o Snowflake (US$ 1.460 por instância), US$ 260 para o PostgreSQL, US$ 153 para o Kafka, US$ 420 para o Flink, US$ 140 para os App Servers e US$ 25 para o ALB. O warehouse é quase tudo.

Em um dia normal, a atualidade p95 é de cerca de 0,70 s, e o Stream Processor fica cerca de 17% ocupado: 4 escritas em andamento de 24.

"Uma venda relâmpago: 3 vezes as alterações durante 30 s" envia 36 alterações por segundo a partir dos 20 segundos, em uma execução de 90 segundos. 24 escritas em andamento movem cerca de 24 / 0,34 ≈ 70 alterações por segundo, então o pico cabe, e o p95 fica em cerca de 0,68 s.

"O warehouse fica lento: cada escrita leva 1,5 s a mais durante 30 s" faz cada escrita levar cerca de 1,84 s a partir dos 20 segundos. 24 escritas em andamento ainda movem cerca de 24 / 1,84 ≈ 13 alterações por segundo, pouco acima das 12 que chegam. O p95 sobe para cerca de 2,4 s, as escritas da loja não percebem, e nenhuma alteração se perde.

Para o desafio de custo, um design de prova fica em 68% do custo da referência (US$ 3.638), abaixo da meta de 70%. Ele mantém 24 partições, mas roda 1 App Server, 1 instância do Flink com concorrência de 12 e 2 instâncias do Snowflake. Durante a lentidão ele move menos alterações do que chegam, e o Stream guarda a diferença; a fila acumulada se esvazia rápido o bastante depois para ficar abaixo de 15 s no p95.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos cards com os valores padrão: Kafka com 6 partições, Flink com 2 instâncias de 4 slots (8) e Snowflake com 1 instância (8 escritas). Custa cerca de US$ 2.178 e passa em "Um dia normal" com um p95 de cerca de 0,80 s. As partições são o menor limite: 6 escritas em andamento movem cerca de 6 / 0,34 ≈ 18 alterações por segundo, e um dia normal precisa de 12.

A venda relâmpago precisa de 36 por segundo. Durante 30 segundos chegam cerca de 18 alterações a mais por segundo do que são gravadas, então cerca de 540 se acumulam no Stream, e quando a venda termina elas se esvaziam a apenas 6 por segundo, a folga que o pipeline tem. A atualidade p95 chega a cerca de 23,7 s, acima do limite de 15 s.

A lentidão é a mesma história pelo outro lado. Com escritas de 1,84 s, 6 em andamento movem apenas cerca de 3,3 alterações por segundo, enquanto 12 continuam chegando. Cerca de 260 alterações se acumulam em 30 segundos, e o p95 chega a cerca de 22,3 s.

Nada se perde em nenhum dos testes, e a loja nunca fica lenta: o Stream faz o seu trabalho. O que quebra é a atualidade. O ponto é este: a vazão de um pipeline que grava em um destino lento é o número de escritas em andamento dividido pelo tempo de escrita. Dimensione as partições, os slots do processador e as escritas do warehouse juntos, para a escrita mais lenta que você precisa aguentar, não para o dia médio.

## O que o simulador deixa de fora

O warehouse grava cada alteração separadamente. Pipelines reais agrupam muitas alterações em uma só carga (Snowpipe, COPY, os micro-lotes de um conector de destino), o que exige muito menos escritas em andamento; a lição sobre o menor limite passa então a valer por lote, e não por alteração. O Debezium não é um card separado: a aresta Publish do banco de dados envia cada alteração confirmada imediatamente, e as reinicializações do próprio conector, os offsets e o snapshot inicial de uma tabela grande não são simulados. Mudanças de esquema, a fusão de atualizações e exclusões em uma única linha e a entrega exatamente uma vez também não são simuladas; nenhum teste derruba o Stream Processor, então não aparecem duplicatas. O Snowflake cobra os segundos em que está ocupado, estendidos pelo seu tempo de auto-suspend, e um pipeline gravando o dia todo o mantém ocupado, então cada instância custa o mês inteiro aqui. Mais instâncias são modeladas como mais escritas de uma vez na mesma velocidade; consultas competindo pelo processamento de um único warehouse não são. O preço do Flink é um preço didático, não uma cotação.

## Coisas para tentar

- Volte o Kafka para 6 partições e mantenha todo o resto. Rode a venda relâmpago e veja qual card é o menor limite agora.
- Dê 1 instância ao Snowflake e rode a lentidão. Compare 8 escritas em andamento com as 22 de que o warehouse lento precisa.
- Volte o Flink para os valores padrão (8 slots), mantenha 24 partições e 3 instâncias do Snowflake, e rode a lentidão de novo.
