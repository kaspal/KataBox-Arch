# Solução comentada

## Para onde vai a carga

A tabela guarda 365 dias em 36,5 GB, então um dia é 0,1 GB. Tudo depende de quanto da tabela uma busca precisa ler para encontrar esse dia.

Se a tabela não é particionada, o warehouse não sabe onde um dia começa, então cada busca lê os 36,5 GB inteiros. Isso leva 0,3 s de overhead + 36,5 s de varredura + 292 arquivos de 128 MB × 20 ms ÷ 8 ≈ 37,5 s, e o BigQuery cobra 36,5 GB, cerca de US$ 0,22, por cada busca. Chegam duas buscas a cada segundo, então cerca de 2 × 37,5 = 75 consultas estariam rodando ao mesmo tempo, muito mais do que qualquer quantidade de slots que você daria a ele.

Particionada por dia, uma busca lê só o seu dia: 0,3 s + 0,1 s + um arquivo ≈ 0,42 s, e 0,1 GB, cerca de US$ 0,0006. Duas buscas por segundo então mantêm cerca de um slot ocupado.

As consultas de um ano inteiro são diferentes: precisam do ano inteiro seja qual for a organização da tabela, então cada uma ainda leva cerca de 37,5 s e custa cerca de US$ 0,22. Em um dia normal há cerca de 0,02 por segundo, menos de um slot ocupado em média. Os testes ocultos mudam isso. A auditoria roda 15 vezes mais, 0,3 por segundo, o que mantém cerca de 11 slots ocupados em média e mais em rajadas. O incidente multiplica todo o tráfego por 10 por 30 segundos: cerca de 8 slots para as buscas mais cerca de 7,5 para as consultas de um ano inteiro.

## O design de referência

O Client dos engenheiros (Timeout 60.000 ms) chama 2 App Servers Go, que consultam o Google BigQuery com 1 instância e Concorrência por instância 32. O BigQuery lê uma tabela Apache Iceberg por uma conexão Consulta, com Particionamento Por dia, Compactação Diário (arquivos de 128 MB) e Dados armazenados 0,04 TB.

Custa cerca de US$ 19.124 por mês: US$ 18.983 pelo BigQuery, US$ 140 pelos App Servers e US$ 1 pela tabela. Da conta do BigQuery, cerca de US$ 3.200 são as buscas de 24 horas e cerca de US$ 15.800 as consultas de um ano inteiro. A execução normal sorteou 8 delas em 5 minutos, cerca de 1 consulta em 75, e elas são a maior parte da conta. O particionamento não ajuda uma consulta que realmente precisa do ano inteiro.

"Um dia de trabalho normal" tem um p95 de cerca de 417 ms e nenhum erro. "Uma auditoria roda quinze vezes as consultas de um ano inteiro de sempre" tem um p95 de cerca de 37,4 s, que são as próprias consultas de um ano inteiro, e nenhum erro: 32 slots seguram as consultas da auditoria e deixam espaço para as buscas. "Um incidente: todo mundo busca no último dia ao mesmo tempo" tem um p95 de cerca de 417 ms e nenhum erro.

O avaliador precifica só o dia normal. Um mês com o tráfego da execução da auditoria cobraria cerca de US$ 173.000, e um mês com o tráfego da execução do incidente cerca de US$ 63.000: uma auditoria que rodasse o mês inteiro estouraria o orçamento, e os testes não conferem isso. Trate as consultas de um ano inteiro como a coisa cara que elas são.

A compactação também importa. Sem ela (Compactação Nenhum), a tabela mantém os arquivos de 8 MB que a ingestão em streaming grava. Uma consulta de um ano inteiro então abre 4.672 arquivos em vez de 292, leva cerca de 48 s, e a auditoria falha no seu p95 de 45 s (48,3 s). As buscas quase não percebem (451 ms).

Particionamento Por hora dá os mesmos resultados aqui: uma busca de 24 horas lê o equivalente a um dia de dados de qualquer jeito.

No BigQuery sob demanda, os slots não custam nada aqui (ele cobra bytes), então a referência tem folga de sobra. Com a Concorrência por instância padrão do warehouse, de 8, o design passa no dia normal, mas falha na auditoria com 11,4% de erros (p95 de 58,9 s) e no incidente com um p95 de 28,9 s: varreduras longas enchem os 8 slots, e as buscas esperam atrás delas. Concorrência 16 passa em tudo (o p95 do incidente fica em cerca de 671 ms); 32 deixa folga.

Este problema não tem desafio de custo. Uma busca por um design mais barato encontra um com cerca de 2% do custo da referência (US$ 321 por mês: a mesma forma e o mesmo particionamento, com um App Server e uma única instância ClickHouse em vez do BigQuery), e o Snowflake no mesmo lugar custa cerca de US$ 1.526. Os dois cobram as horas em que um warehouse roda, não os bytes que ele varre, e varrem no padrão de 1 GB/s, o menor tamanho: uma varredura mais rápida custaria mais. Mas eles só passam por causa de uma lacuna que o simulador ainda tem (veja a ressalva abaixo): uma pequena instância roda 32 varreduras de um ano inteiro lado a lado, cada uma em velocidade máxima. Uma prova que se apoia em uma lacuna não é uma lição, então não há desafio.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com a tabela deixada em Particionamento Nenhum. Ela falha em todos os testes, incluindo o visível.

Em "Um dia de trabalho normal" cada busca lê o ano inteiro e leva cerca de 37,5 s. Os 32 slots enchem na hora, as consultas ficam na fila, e depois de 60 s o Client desiste: 90,1% das consultas falham, com um p95 de cerca de 60,1 s. O warehouse fica 97% ocupado e os App Servers, esperando por ele, 87%. Cada consulta que conseguiu um slot (cerca de metade delas) foi cobrada pelo ano inteiro que leu: só o BigQuery chega a cerca de US$ 562.000 por mês, 16 vezes o orçamento. A auditoria (90,8% de erros) e o incidente (92,0% de erros) falham do mesmo jeito.

Mais slots não resolveriam: 75 consultas ao mesmo tempo com 37,5 s cada ainda erram a meta de 2 s, e a conta cresce com cada consulta que roda. A correção é ler menos.

A lição é esta: um warehouse cobra, e espera, pelo que lê, não pelo que você perguntou. Particione a tabela pela coluna em que as suas consultas filtram, aqui o timestamp, para que uma busca de um dia leia um dia. Depois dimensione o warehouse para as consultas que ainda leem tudo.

## O que o simulador deixa de fora

Uma busca real nas últimas 24 horas costuma tocar duas partições de dia (ontem e hoje), então lê até o dobro; aqui ela lê um dia. O BigQuery real sob demanda roda as consultas em um pool compartilhado de slots com limites próprios; aqui a Concorrência por instância é uma prop que você define, e ela não custa nada. Um warehouse cobrado por tempo paga pela sua taxa de varredura por consulta (uma varredura mais rápida é um tamanho maior), mas não por quantas consultas rodam ao mesmo tempo: a Concorrência por instância é gratuita, e cada consulta varre na taxa máxima não importa quantas rodem ao lado dela. Isso favorece um warehouse pequeno de Snowflake ou ClickHouse: um X-Small real divide os seus poucos núcleos entre as consultas, e as consultas de um ano inteiro levariam muito mais tempo. Tabelas colunares leem só as colunas que uma consulta cita; aqui o tamanho de uma consulta é fixo. O cache de resultados do BigQuery não é usado: a tabela de logs muda o tempo todo, o que invalida os resultados em cache, então nenhuma consulta aqui se repete. A gravação dos logs na tabela não é simulada. A conta mensal supõe que o pico dura o mês inteiro; o tráfego real cai à noite.

## Coisas para experimentar

- Volte o Particionamento para Nenhum e rode o dia normal. Observe os slots do warehouse e o custo do BigQuery.
- Defina a Compactação em Nenhum e rode a auditoria. Compare o tempo das consultas de um ano inteiro com o limite de p95 dela.
- Defina a Concorrência por instância em 8 e rode o incidente.
- Troque o BigQuery pelo Snowflake e compare os custos, e depois leia "O que o simulador deixa de fora" de novo.
