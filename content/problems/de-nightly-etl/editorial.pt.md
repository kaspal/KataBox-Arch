# Solução comentada

## Para onde vai a carga

Meça o banco de dados em conexões ocupadas. Um card PostgreSQL tem concorrência de 100: ele trabalha em 100 consultas ao mesmo tempo, e o resto espera na fila. Ler um pedido leva cerca de 5 ms. Uma página de 576 KB leva 5 × (1 + 576 / 64) = 50 ms na mediana, e cerca de 64 ms em média quando se conta a cauda lenta.

O app envia 1.400 consultas por segundo a cerca de 6 ms cada: mais ou menos 9 conexões ocupadas. A exportação envia 600 páginas por segundo a cerca de 64 ms cada: mais ou menos 38. Juntas, isso é menos da metade de um banco de dados, e o teste visível passa com um único primário.

"A exportação leva 3× os dados" mantém a mesma janela noturna, então a exportação lê páginas três vezes mais rápido: 1.800 por segundo, mais ou menos 115 conexões ocupadas. Isso é mais do que um banco de dados tem. Quando todas as conexões estão ocupadas, toda nova consulta espera na mesma fila, e as leituras rápidas do app esperam atrás de páginas da exportação que levam 50 ms ou mais cada.

A exportação só lê, e consegue conviver com dados de alguns milissegundos atrás. Essas leituras não precisam cair no card que tem que receber todas as escritas.

## O design de referência

Um AWS ALB envia o tráfego do app para 2 App Servers Go, ligados com Consulta a um SQL Database PostgreSQL: o primário. Um Airflow Scheduler publica as páginas da exportação em uma Queue RabbitMQ. Um Celery Worker com 4 instâncias, concorrência por instância de 64 e tempo de serviço de 2 ms as consome e é ligado com Consulta a um segundo SQL Database PostgreSQL, que o primário alimenta com Replicar. "Ler de" fica em "Primário e réplicas". Isso custa cerca de US$ 1.055 por mês: US$ 260 por cada banco de dados, US$ 280 pelos Workers, US$ 140 pelos App Servers, US$ 70 pela Queue, US$ 25 pelo ALB e US$ 20 pelo Scheduler.

Os dois bancos de dados formam um cluster. As escritas vão para o primário; as leituras se espalham pelo primário e pela réplica. Em "Uma noite com a exportação rodando" o primário fica 24% ocupado e a réplica 23%, onde um primário sozinho ficaria 47% ocupado. O p95 é de cerca de 104 ms, que é principalmente o próprio tempo de leitura das páginas da exportação, sem erros. Cerca de 0,09% das leituras são desatualizadas: uma leitura do app que chegou à réplica dentro do seu atraso de replicação de 50 ms depois de o pedido ser atualizado.

Em "A exportação leva 3× os dados" cada banco de dados recebe cerca de metade das mais ou menos 115 conexões ocupadas da exportação, mais a sua parte do app. Nenhum dos dois esgota, e o p95 é de cerca de 132 ms sem erros.

"Uma réplica falha durante a exportação" derruba a réplica aos 20 segundos, por 40 segundos, em uma execução de 90 segundos. Este teste permite 3% de erros e 97% de disponibilidade. Por cerca de dois segundos, até os health checks perceberem, as leituras ainda vão para a réplica morta e falham: 0,67% das requisições ao longo de toda a execução. Depois o primário recebe todas as leituras. No ritmo normal da exportação um banco de dados consegue fazer isso, como a primeira tentativa mostra. As páginas da exportação pegas pela falha são tentadas de novo a partir da Queue, o que lhes custa alguns segundos. O p95 é de cerca de 106 ms.

Para o desafio de custo, um design de prova fica em 78% do custo da referência (US$ 825), abaixo da meta de 80%. Ele mantém os dois bancos de dados, mas roda 1 App Server, 2 instâncias de Worker e um Temporal Scheduler em vez do Airflow, que é cobrado por ação e quase não custa nada neste ritmo. Ele não pode tirar nenhum dos bancos de dados: um card não consegue carregar a exportação triplicada junto com o app.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com um único SQL Database PostgreSQL: os App Servers e os Workers de exportação leem os dois do primário. Custa cerca de US$ 795 e passa em "Uma noite com a exportação rodando" com um p95 de cerca de 104 ms e o primário 47% ocupado.

Em "A exportação leva 3× os dados" o primário fica sem conexões nos primeiros segundos. As páginas da exportação se acumulam na Queue mais rápido do que o banco de dados consegue lê-las, então a espera delas cresce a cada segundo, e o p95 chega a cerca de 11,8 segundos. O app sofre junto: suas leituras e atualizações esperam na mesma fila que as páginas da exportação, os slots dos App Servers enchem de requisições esperando o banco de dados, e a partir de cerca de 3 segundos, uns 10% de todas as requisições falham. Ao longo de todo o teste são 9,87% de erros, cada um deles a requisição de um cliente.

Diminuir os Workers de exportação para que segurem menos conexões não a salva: aí a exportação não consegue ler 1.800 páginas por segundo, e as páginas esperando na Queue também contam no p95.

A questão é esta: uma leitura de analytics e a leitura de um cliente disputam as mesmas conexões, e a pesada ganha. Dê ao trabalho pesado e somente de leitura sua própria cópia dos dados, para que o primário guarde suas conexões para o app e para as escritas.

## O que o simulador deixa de fora

Em uma configuração real você aponta a exportação para o endereço próprio da réplica, então o primário nunca a vê. O simulador espalha toda leitura, a do app e a da exportação, por todos os membros saudáveis do cluster, então aqui a réplica recebe metade da carga de leitura em vez de receber a exportação sozinha. O atraso de replicação é fixo em 50 ms: uma réplica que fica para trás enquanto reaplica uma carga pesada de escrita não é simulada, nem consultas em uma réplica canceladas porque entram em conflito com essa reaplicação. Discos, o buffer cache que uma varredura grande expulsa, o vacuum e o write-ahead log também não são simulados. Uma exportação real roda por horas; os testes simulam um minuto ou um minuto e meio dela no seu ritmo de trabalho, e o intervalo do Scheduler não muda a carga. Gravar os arquivos de analytics não faz parte do problema. Aumentar a concorrência por instância de um banco de dados não custa nada aqui; um banco de dados real tem um número fixo de núcleos e discos, então isso não compraria capacidade.

## Coisas para testar

- Defina "Ler de" no primário da referência como "Somente o primário" e rode o teste de 3×. Compare com a primeira tentativa.
- Dê ao Celery Worker da primeira tentativa 1 instância e rode o teste visível. Observe a espera das páginas da exportação.
- Rode "Uma réplica falha durante a exportação" na referência e olhe os segundos logo depois da queda.
