# Solução comentada

## Para onde vai a carga

Uma consulta de bloco que o Cache de resultados não consegue responder custa 300 ms de overhead mais 0,5 GB de varredura. Um cluster tem 8 slots, mas varre 1 GB/s no total: as instâncias de um data warehouse dividem sua taxa de varredura entre as consultas que rodam ao mesmo tempo, então oito varreduras juntas recebem um oitavo cada. Um cluster termina no máximo 2 consultas com varredura por segundo, não importa quantos slots tenha.

Em uma hora normal, 20 carregamentos de bloco por segundo, com 60% respondidos pelo Cache de resultados, deixam 8 consultas completas por segundo: 4 GB/s de varredura, o equivalente a quatro clusters. Às 9 da manhã o tráfego é dez vezes isso: 80 consultas completas por segundo precisam de 40 GB/s, ou 40 clusters, e no Snowflake cada cluster custa US$ 1.460 por mês enquanto roda.

Mas a corrida não são 200 perguntas diferentes por segundo. São os mesmos 400 blocos, pedidos de novo e de novo. Um cache na frente, com o bloco como chave e TTL de 600 s, pergunta ao data warehouse cerca de 400 / 600 ≈ 0,7 vez por segundo depois de aquecido, seja a 20 carregamentos por segundo ou a 200. A partida a frio é o único momento difícil: no máximo 400 consultas, uma por bloco, se as requisições por um bloco ausente esperarem por uma única consulta em vez de cada uma rodar a sua. Cerca de 40% delas varrem, até 80 GB nos primeiros segundos. Um cluster precisa de mais de um minuto para isso, muito além dos 5 s do cliente; cinco clusters varrem 5 GB/s e alcançam enquanto os blocos populares já estão em cache.

## O design de referência

Um AWS ALB envia o tráfego para 2 Go App Servers. Eles leem os blocos de um Cache Redis com TTL de 600 s e "Agrupar misses (proteção contra stampede)" ligado; em uma falha de cache, consultam um único Data warehouse Snowflake com 5 clusters (Instâncias 5) e os demais padrões (Concorrência por instância 8, Cache de resultados ligado, Suspender automaticamente após 60 s). Em uma hora normal custa cerca de US$ 4.448 por mês: US$ 4.258 pelo data warehouse, US$ 140 pelos App Servers, US$ 24 pelo Redis e US$ 25 pelo ALB. O data warehouse só é cobrado pelos segundos em que roda, e com o cache na frente ele fica ocioso por longos períodos. O p95 fica em cerca de 18,6 ms, sem erros.

"9 da manhã: caches vazios, depois dez vezes o tráfego por 40 s" começa com um Redis vazio e multiplica o tráfego por dez a partir do segundo 5. Os primeiros carregamentos de cada bloco falham no cache juntos; a proteção contra stampede envia uma consulta por bloco, o Cache de resultados responde a 60% delas em cerca de 30 ms, e as outras dividem os 5 GB/s dos cinco clusters por alguns segundos. O p95 do teste fica em cerca de 37,2 ms, sem erros. O data warehouse roda mais, então este teste cobra cerca de US$ 7.489.

"O data warehouse fica lento" adiciona 3 s a toda consulta que varre, a partir do segundo 20, por 40 segundos. Só as poucas falhas de cache chegam ao data warehouse, e o Cache de resultados dele responde a algumas delas sem varrer. O p95 fica em cerca de 20,2 ms, sem erros.

O cache na frente e o Cache de resultados são ambos necessários. Com o Cache de resultados desligado, todas as consultas da partida a frio varrem, e a corrida falha com cerca de 25% de erros. Com um cluster em vez de cinco, as varreduras da partida a frio ficam na fila umas atrás das outras e a corrida falha com cerca de 23% de erros; com quatro, cerca de 0,24% dos carregamentos falham, mais do que os 99,9% de disponibilidade permitem. A proteção contra stampede é um seguro barato: com cinco clusters a corrida ainda passa sem ela, mas cada carregamento de um bloco ausente passa a iniciar sua própria consulta.

O único design mais barato do desafio de custo move as tabelas para o ClickHouse, o que este enunciado descarta (os dados vivem no Snowflake), então este problema não tem desafio de custo: o data warehouse é a maior parte da conta.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo ALB e 2 Go App Servers consultando um único cluster Snowflake diretamente, com o Cache de resultados ligado e sem cache na frente. Custa cerca de US$ 1.625 por mês, porque o data warehouse fica ocupado o tempo todo. Ela falha até em "Uma hora normal": 8 consultas com varredura por segundo pedem 4 GB/s a um cluster que varre 1 GB/s, a fila cresce desde os primeiros segundos, as consultas esperam além do timeout de 5 s do cliente ou são recusadas, e cerca de 85% dos carregamentos falham (p95 de cerca de 4.957 ms).

Às 9 da manhã ela precisa de 40 GB/s e tem 1, e cerca de 97% dos carregamentos falham. O Cache de resultados não a salva: uma consulta repetida é rápida, mas ainda ocupa um slot e um lugar na fila, e 40% da corrida ainda varre. Quando o data warehouse fica lento, cerca de 88% dos carregamentos falham.

Adicionar clusters é a saída cara. Aqui, 40 clusters ocupados durante a corrida cobrariam cerca de 40 × US$ 1.460 = US$ 58.400 por mês, muito acima do orçamento; mesmo um data warehouse real que se suspende automaticamente rodaria os 40 toda manhã para responder aos mesmos 400 blocos. A lição é esta: um painel são poucas perguntas feitas muitas vezes. Responda a cada uma uma vez, guarde a resposta pelo tempo que os dados permitem, e deixe para o data warehouse o trabalho que é realmente novo.

## O que o simulador deixa de fora

O Cache de resultados do data warehouse é modelado como uma parcela fixa de consultas (60%) respondidas rapidamente; um real depende do texto exato da consulta, do papel do usuário e de as tabelas terem mudado desde então, e a carga de cada hora o esvazia. O escalonamento automático multi-cluster do Snowflake (adicionar clusters quando as consultas ficam na fila) não é simulado: Instâncias é um número fixo de clusters. Aumentar Concorrência por instância adiciona slots, mas não varredura: as consultas em um cluster dividem sua taxa de varredura, como em um data warehouse real. A cobrança mínima de 60 s do Snowflake cada vez que um cluster é retomado, e o custo de carregar os dados a cada hora, não são cobrados. Os preços são os preços didáticos do registro. A corrida é reduzida a 40 segundos.

## Coisas para testar

- Defina Instâncias do data warehouse como 1, depois 4, e rode o teste das 9 da manhã. Observe a fila do data warehouse nos primeiros segundos.
- Desligue "Agrupar misses (proteção contra stampede)" no Cache Redis e rode o teste das 9 da manhã. Conte as consultas que chegam ao data warehouse.
- Desligue o Cache de resultados no data warehouse e rode o teste das 9 da manhã de novo.
- Remova o Cache Redis e dê ao data warehouse mais clusters até o teste das 9 da manhã passar. Compare a conta com a da referência.
