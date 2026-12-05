# Solução comentada

## Para onde vai a carga

De dia o warehouse faz uma coisa só: gráficos de tendência. Cada gráfico lê 1,5 GB, seja qual for a organização da tabela, então leva 0,3 s de overhead + 1,5 s de varredura + 12 arquivos de 128 MB × 20 ms ÷ 8 ≈ 1,83 s. Um gráfico por segundo traz 1,5 GB por segundo para um warehouse cujas três instâncias varrem 3 GB por segundo entre elas: metade da sua taxa de varredura.

A execução de retenção acrescenta uma exclusão por segundo. Uma exclusão precisa de um dia da sua tabela, 0,4 GB. Quanto ela lê depende da organização da tabela:
- **Particionada por dia**, as linhas de cada dia ficam em arquivos só delas. A exclusão lê os arquivos desse dia e nada mais: 0,3 s + 0,4 s + cerca de 3 arquivos ≈ 0,71 s, e 0,4 GB. A execução então traz 1,5 + 0,4 = 1,9 GB por segundo, abaixo dos 3 GB que as instâncias varrem.
- **Sem partição**, linhas dos 90 dias estão misturadas em cada arquivo. Qualquer arquivo pode ter uma linha que precisa sair, então a exclusão lê, e reescreve, a tabela inteira: 36 GB. Uma exclusão por segundo traz 36 GB por segundo, doze vezes o que as instâncias varrem.

As instâncias dividem a sua taxa de varredura, então cada GB que uma exclusão lê é um GB atrás do qual os gráficos ficam na fila. É por isso que as exclusões quebram os gráficos, e não só a si mesmas.

## O design de referência

O Client dos analistas chama um App Server Go, que consulta um Data Warehouse Snowflake com 3 instâncias. O Snowflake lê as tabelas Apache Iceberg por uma conexão Consulta, com Particionamento Por dia, Compactação Diário (o padrão, arquivos de 128 MB) e Dados armazenados 7,2 TB. Para a execução de retenção, o Airflow publica as tarefas de exclusão em uma Queue Amazon SQS, e 2 Workers Celery (o padrão, 16 slots) as pegam e enviam cada exclusão ao mesmo Snowflake.

Custa cerca de US$ 4.850 por mês: US$ 4.380 pelo Snowflake (US$ 1.460 por instância), US$ 170 pelas tabelas armazenadas (7,2 TB a US$ 0,023 por GB-mês), US$ 140 pelos App Servers, US$ 140 pelos Workers e US$ 20 pelo Airflow. O SQS não custa nada em um dia de trabalho: nenhuma tarefa entra na fila.

"Um dia de trabalho" tem um p95 de cerca de 1,84 s e nenhum erro. "A execução noturna de retenção" tem um p95 de cerca de 2,03 s e nenhum erro: as exclusões levam menos de um segundo cada, os Workers ficam cerca de 6% ocupados, e os gráficos quase não percebem.

Três instâncias são necessárias só para os gráficos. Com 2, o dia de trabalho já falha: 1,5 GB por segundo contra 2 GB por segundo deixa rajadas de gráficos esperando além do timeout de 5 s, com 5,3% de erros e um p95 de cerca de 3,9 s.

Particionamento Por hora dá os mesmos resultados aqui: uma exclusão de um dia lê um dia de qualquer jeito.

Para o desafio de custo, um design de prova custa cerca de US$ 1.060, 22% da referência. Ele mantém as partições por dia e a forma, troca o Snowflake por 3 instâncias ClickHouse (US$ 250 cada em vez de US$ 1.460), e roda um App Server, um Worker e um scheduler Temporal. O ClickHouse varre no mesmo 1 GB/s por instância aqui, então o mesmo dimensionamento vale por um preço menor. As partições são o que o fazem passar: o desafio é sobre custo, a lição é sobre a organização.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com a tabela deixada em Particionamento Nenhum. Custa os mesmos US$ 4.850 e passa em "Um dia de trabalho" exatamente como a referência (p95 de cerca de 1,84 s): os gráficos leem os 90 dias de qualquer jeito, então nada em um dia normal diz que a organização está errada.

A execução de retenção diz. Cada exclusão lê a tabela inteira de 36 GB, e chega uma a cada segundo: o warehouse fica cerca de 34,5 GB mais atrasado a cada segundo (36 + 1,5 − 3). Em poucos segundos, cada gráfico tem minutos de varredura à frente, e o Client desiste depois de 5 s. Cerca de 90,4% das requisições falham, com um p95 de cerca de 109 s. Os Workers ficam 91% ocupados, segurando os seus slots enquanto as exclusões se arrastam por uma fila acumulada que só cresce.

Mais instâncias não resolvem. Com 12 instâncias (cerca de US$ 17.990 por mês, mais que o dobro do orçamento), 72,9% das requisições ainda falham durante a execução: só as exclusões precisariam de cerca de 36 instâncias para dar conta, antes de qualquer gráfico rodar.

A lição é esta: uma política de retenção é uma exclusão que você roda toda noite, então organize a tabela para ela. Particione pela coluna pela qual a política envelhece os dados, aqui o dia do evento, e expirar dados antigos vira descartar partições antigas. Sem partições, excluir um dia antigo significa reescrever todos os dias.

## O que o simulador deixa de fora

No Iceberg ou no Delta reais, uma exclusão cujo filtro casa com partições inteiras é uma mudança de metadados: a tabela para de listar esses arquivos, e nada é lido. Aqui a exclusão ainda lê o seu dia uma vez, o que é conservador. Os próprios arquivos ficam no armazenamento de objetos até um job de expiração de snapshots removê-los; esse job, e o armazenamento que ele libera, não são simulados, então os Dados armazenados ficam em 7,2 TB. Tabelas reais têm tamanhos diferentes, e as 200 exclusões da execução vêm na ordem em que o Airflow as enviar; aqui cada tabela tem o mesmo tamanho, e um teste simula 90 segundos da execução com uma exclusão por segundo. O Snowflake cobra os segundos em que está ocupado, estendidos pelo seu tempo de suspensão automática; os gráficos o mantêm ocupado o dia todo, então cada instância cobra o mês inteiro. O preço do ClickHouse é um preço didático, e o simulador trata as varreduras dele como as do Snowflake.

## Coisas para experimentar

- Volte o Particionamento para Nenhum e rode "Um dia de trabalho": passa. Nada avisa você até a noite.
- Dê ao design sem partições 12 instâncias Snowflake e rode a execução de retenção de novo. Compare o custo dele com o da referência.
- Defina o Snowflake com 2 instâncias na referência e rode "Um dia de trabalho".
