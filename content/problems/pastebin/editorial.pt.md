# Solução comentada

## Para onde vai a carga

Com 2.000 requisições/s, cerca de 1.700 são leituras e cerca de 300 são criações. O peso está nas criações: cada uma carrega até 1 MB. Neste simulador um SQL Database fica mais lento com o tamanho do payload, por um fator de 1 + KB / 64. Uma escrita de 1 MB, portanto, leva cerca de 17 vezes uma pequena, por volta de 85 ms, e segura uma das conexões do banco de dados o tempo todo. O Object Storage se comporta de outro jeito: cerca de 50 ms qualquer que seja o tamanho, e muito mais requisições em paralelo.

As leituras seguem uma Zipf de 1,0 sobre 5 milhões de pastes, então um cache na frente do armazenamento pega uma boa parte delas.

## O design de referência

Um Load Balancer distribui o tráfego entre 4 App Servers Go. As leituras consultam primeiro um Cache Redis de 4 GB e, em uma falha de cache, seguem para o Object Storage (S3). As criações gravam o corpo direto no Object Storage. Não há SQL Database no design.

Custa cerca de US$ 4.840 por mês, e a maior parte disso são escritas no Object Storage: o S3 cobra US$ 5 por milhão de PUTs e US$ 0,40 por milhão de GETs, então as 300 criações por segundo custam cerca de US$ 3.900 por mês. Ele passa na rajada com um p95 perto de 127 ms, e sobrevive ao cache frio porque o Object Storage consegue atender sozinho cada leitura enquanto o cache aquece.

## Por que a primeira tentativa quebra

Uma primeira tentativa natural é um Load Balancer, 2 App Servers Go e um único banco de dados PostgreSQL guardando tudo. Em um dia normal ela passa, com um p95 perto de 125 ms.

"Uma rajada de pastes grandes" envia 5 vezes as criações habituais, cerca de 1.500 escritas grandes por segundo. Cada uma segura uma conexão do banco de dados por cerca de 85 ms, então as 100 conexões enchem. As threads dos App Servers esperam o banco de dados enquanto seguram o seu próprio slot, os App Servers também ficam sem threads, e as leituras ficam presas atrás das escritas. Cerca de 42% das requisições falham. "Cache frio depois de um reinício" começa com todos os caches vazios, o que um design que depende do cache para proteger um armazenamento lento também vai sentir.

## Coisas para experimentar

- Volte o PostgreSQL como armazenamento dos pastes, mantenha o Cache e rode a rajada. Veja até onde só o cache leva você.- Reduza ou remova o Cache e compare o custo: menos acertos de cache significam mais requisições ao Object Storage.
- Rode "Cache frio depois de um reinício" e veja a taxa de acerto subir com o tempo.
