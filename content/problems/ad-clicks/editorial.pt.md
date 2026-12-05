# Solução comentada

## Para onde vai a carga

Com 10.000 requisições/s, cerca de 9.900 são cliques e cerca de 100 são leituras dos totais de um anúncio. Cada clique é uma mensagem no stream e um incremento de um contador.

O Kafka (Amazon MSK) é cobrado por broker, não por mensagem: um broker custa US$ 153 por mês, não importa quantos cliques passem por ele, e as partições são grátis. A maior parte da conta são as instâncias que fazem o trabalho.

Cada partição entrega um clique por vez, então as partições limitam quantos cliques são contados ao mesmo tempo, e o lugar onde o contador fica define quanto tempo leva cada clique. Um incremento no Redis leva uma fração de milissegundo; uma escrita no PostgreSQL, cerca de 5 ms, mais a espera por uma vaga do banco. Nas execuções do avaliador, um clique ocupa uma vaga por cerca de 3,6 ms com os contadores no Redis e cerca de 10 ms com PostgreSQL. Com 128 partições, isso dá um teto de cerca de 35.000 cliques por segundo com Redis e cerca de 12.800 com PostgreSQL.

## O design de referência

Um Load Balancer (AWS ALB) envia os servidores de anúncios para 4 instâncias Go do Click collector. O collector publica cada clique em um stream Kafka com 128 partições. 16 instâncias Celery de Aggregators, com 1 ms de trabalho por clique, o consomem; com a concorrência padrão do Celery, 8, são 128 vagas, uma por partição. Elas incrementam o contador do anúncio em um Cache Redis com TTL de 86.400 s, e o collector lê os totais desse mesmo Redis. Isso custa cerca de US$ 1.614 por mês, dos quais os Aggregators são US$ 1.120 e o Kafka US$ 153. Em um dia normal, os cliques são contados com p95 de cerca de 20 ms, e os Aggregators ficam cerca de 28% ocupados.

"Um anúncio viraliza" dobra o tráfego por 20 segundos, a partir do segundo 20, e concentra os cliques em poucos anúncios (Zipf 1,8), com limite de p95 de 10 s. Cerca de 19.800 cliques por segundo ficam bem abaixo do teto, então o p95 continua em cerca de 20 ms. "Eventos atrasados chegam de uma vez" multiplica o tráfego por 4 por 10 segundos, a partir do segundo 20, com o limite de 30 s. Cerca de 39.600 cliques por segundo passam um pouco do que 128 partições contam, então se forma uma fila acumulada de uns 40.000 cliques, que depois se esvazia em alguns segundos: o p95 fica em cerca de 1,2 s. O Kafka não cobra as mensagens extras, então a conta fica em cerca de US$ 1.614 nos dois.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é o mesmo pipeline com os contadores no PostgreSQL: cada clique é um incremento no banco, e os totais também são lidos dele. Custa cerca de US$ 1.928 por mês e passa em "Um dia normal" com p95 de cerca de 31 ms, mas o PostgreSQL já está cerca de 65% ocupado e os Aggregators cerca de 78%: as vagas deles passam a maior parte do tempo esperando o banco.

O dobro de cliques no teste viral é mais do que o PostgreSQL consegue escrever e mais do que os 12.800 por segundo que os Aggregators conseguem passar por ele. Os Aggregators lotam esperando, as leituras de totais ficam na fila atrás das escritas, e cerca de 5% das requisições são descartadas, com p95 de cerca de 8 s. No teste de eventos atrasados, cerca de 19% são descartadas. Mais Aggregators só esperariam o mesmo banco.

## O que o simulador deixa de fora

Agregadores reais pré-agregam: somam os cliques por anúncio em memória e escrevem o total de cada anúncio uma vez por janela, de um segundo ou um minuto, o que exige muito menos escritas. Sistemas reais também contam por tempo do evento, pelo minuto em que o clique aconteceu e não por quando chegou, e decidem quanto esperar por cliques atrasados. Nada disso é simulado, nem a contagem exatamente uma vez: um clique repetido em nova tentativa pode ser contado duas vezes. Contadores mantidos só na memória do Redis podem se perder em um reinício; um sistema real faz snapshots deles em armazenamento durável. O simulador também não modela um anúncio quente sobrecarregando a única partição para onde vão os cliques dele: a carga do teste viral é o tráfego extra.

## Coisas para testar

- Reduza as partições da referência para 64 e execute "Eventos atrasados chegam de uma vez". Veja a fila acumulada crescer e o p95 subir.
- Mantenha 128 partições, mas baixe os Aggregators para 8 instâncias (64 vagas). Veja quantas partições ficam ociosas.
- Na primeira tentativa, dobre os Aggregators e execute "Um anúncio viraliza". Veja se mais vagas ajudam quando o limite é o banco.
