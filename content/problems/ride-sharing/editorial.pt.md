# Solução comentada

## Para onde vai a carga

Com 15.000 requisições/s, cerca de 14.700 são pings de localização e cerca de 300 são pedidos de corrida. Este é um problema de escrita. Um cache não ajuda os pings, porque cada um substitui o anterior e ninguém o lê duas vezes. O que ajuda é espalhar as escritas por muitas máquinas independentes. Um NoSQL Store faz isso pela chave: a chave de cada motorista sempre cai na mesma partição, então a carga se divide entre as partições desde que nenhum motorista sozinho domine. O Cassandra aqui atende 32 requisições ao mesmo tempo por partição, com cerca de 3 ms cada, então cada partição aguenta cerca de 10.000 escritas por segundo.

## O design de referência

Um Network Load Balancer distribui o tráfego entre 8 App Servers Go. Os pings são gravados no Cassandra com 16 partições, cerca de 160.000 escritas por segundo de capacidade. Os pedidos de corrida leem um Cache Redis de 2 GB que guarda o índice de motoristas próximos.

Isso custa cerca de US$ 4.621 por mês, a maior parte nos nós do Cassandra: 16 partições a US$ 250 por nó são US$ 4.000. O p95 fica em cerca de 23 ms em um dia normal. O pico em toda a cidade, que triplica o tráfego por 25 segundos, ainda deixa cada partição bem abaixo do seu limite. No estádio, as chaves dos motoristas ficam muito concentradas (Zipf 1,3), então uma partição recebe muito mais que a sua parte. Com 16 partições a quente fica abaixo do seu limite, e os erros ficam abaixo de 0,1%.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa os mesmos App Servers, mas grava cada ping em um único primário PostgreSQL. O PostgreSQL tem 100 conexões com cerca de 5 ms por escrita pequena, então chega ao máximo perto de 20.000 escritas por segundo. Um dia normal cabe, com um p95 perto de 31 ms. O pico envia cerca de 44.000 escritas por segundo, as conexões se esgotam, os slots dos App Servers se acumulam esperando por elas, e cerca de 44% das requisições falham.

## Coisas para experimentar

- Reduza o Cassandra para 4 partições e rode o teste visível. Depois procure a partição quente.
- Corte os App Servers pela metade e veja se o pico ainda passa.
- Troque o armazenamento pelo DynamoDB, que cobra cada escrita em vez de cada partição, e compare o custo mensal. O que mexe na conta, as partições ou as requisições?
