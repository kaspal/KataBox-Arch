# Solução comentada

## Para onde vai a carga

Com 10.000 requisições/s e 97% de leituras, cerca de 9.700 requisições/s abrem um feed e cerca de 300 publicam um post. Cada leitura devolve uma página de 16 KB. Os posts parecem pequenos, mas cada um se espalha: com 10 seguidores em média, 300 posts viram cerca de 3.000 escritas de feed por segundo, e um único post de uma conta com 50 vezes mais seguidores vira cerca de 500. Se essas escritas de feed e as leituras dividem um banco de dados, elas brigam pelas mesmas conexões.

## O design de referência

Um Load Balancer distribui o tráfego entre 6 App Servers Go. Uma leitura consulta primeiro um Cache Redis de feeds de 16 GB. Um acerto de cache encerra a requisição; uma falha de cache lê o PostgreSQL, que roda como um primário com uma réplica, e preenche o cache. Um post é gravado no primário e publicado em um Stream Kafka com 32 partições, e o App Server fica livre de novo. 4 Workers de fan-out (Celery) consomem o Stream e gravam o post no feed de cada seguidor no Cache.

Isso custa cerca de US$ 1.593 por mês e tem um p95 perto de 23 ms em um dia normal. Passa nos dois testes ocultos. Os feeds já estão montados quando os leitores chegam, e uma rajada de posts só mantém os Workers mais ocupados por um tempo, sem deixar o caminho de leitura mais lento.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum mantém os mesmos App Servers, publica os posts em uma Queue RabbitMQ e faz os Workers gravarem linhas de feed no único banco de dados PostgreSQL. As leituras vêm direto desse banco de dados. Mas cada leitura de 16 KB e cada escrita de feed caem no mesmo banco de dados, e o p95 fica em cerca de 84 ms em um dia normal.

Os testes ocultos vão além. "Todo mundo abre o app ao mesmo tempo" triplica o tráfego por 15 segundos. O banco de dados não tem folga, as threads se acumulam e cerca de 33% das requisições falham. "Notícia de última hora" envia 4 vezes os posts. As escritas de feed ocupam uma parte maior do banco de dados, as leituras ficam na fila atrás delas e cerca de 5% das requisições falham.

## Coisas para experimentar

- Tire o Cache do caminho de leitura e rode "Um dia normal" de novo. Observe o p95 e a carga do banco de dados.
- Reduza o Cache de feeds para 2 GB e compare a taxa de acerto.
- Remova os Workers de fan-out um de cada vez e descubra com quão poucos ainda dá para acompanhar.
