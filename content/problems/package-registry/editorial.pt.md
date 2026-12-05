# Solução comentada

## Para onde vai a carga

A 2.000 requisições/s, cerca de 1.000 são consultas de versões, cerca de 998 são downloads de tarballs e cerca de 2 são publicações. Nada disso é muito trabalho para as máquinas: uma instância de App Server Go tem 64 slots, e um membro PostgreSQL responde milhares de consultas por segundo. As duas partes difíceis estão em outro lugar.

- **Downloads.** O armazenamento de objetos leva cerca de 50 ms na mediana e muito mais na cauda. Metade de todas as requisições são downloads, então, se cada um vai ao armazenamento de objetos, o p95 é o p95 do armazenamento de objetos.
- **Atualidade.** A lista de versões do pacote mais popular é lida mais de cem vezes por segundo. Se uma cópia em cache vive 5 minutos, toda instalação nesses 5 minutos perde a versão que acabou de ser publicada.

Tarballs e listas de versões precisam de tratamentos opostos: um nunca muda, a outra muda a cada publicação.

## O design de referência

- **Downloads** vão dos gerenciadores de pacotes a uma CDN CloudFront, que busca as falhas de cache no S3. Um tarball nunca muda, então uma cópia na CDN nunca fica desatualizada, e o TTL padrão de uma hora serve.
- **Consultas** passam por um Load Balancer AWS ALB até a Registry API, um App Server Go com as 2 instâncias padrão. Ela lê primeiro um Cache Redis e, em uma falha de cache, o PostgreSQL.
- **Publicações** passam pelo mesmo Load Balancer até a Publish API, um segundo App Server Go com 2 instâncias. Ela guarda o tarball no S3, grava a versão no PostgreSQL e então grava a nova lista de versões no mesmo Redis. Essa última chamada é um write-through: o Cache guarda a lista nova no momento em que a publicação termina.

Isso custa cerca de US$ 3.519 por mês, dos quais a CDN são cerca de US$ 2.827, com um p95 perto de 22 ms.

A única prop que mudou é o **TTL do Cache: 3.600 segundos** (padrão 300). Com write-through, o TTL não decide mais quão atualizada está uma lista: toda publicação substitui a própria entrada. O TTL agora só decide por quanto tempo uma lista que não mudou fica em cache, então um mais longo mantém mais pacotes quentes. Com os 300 segundos padrão o design também passa, com um p95 perto de 25 ms.

"Dia de lançamentos: uma onda de publicações" multiplica as publicações por 20, para cerca de 40 por segundo, e permite no máximo 2% de consultas desatualizadas. Com write-through, só cerca de 0,03% estão desatualizadas, e o p95 fica em cerca de 34 ms, porque as publicações esperam o S3 e agora são 2% das requisições.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum parece quase igual: a CDN para os tarballs, a Registry API com o Redis no TTL padrão de 300 segundos, e a Publish API. Mas a Publish API grava só no S3 e no PostgreSQL, e deixa o Cache de lado. Ela custa o mesmo, cerca de US$ 3.519, e passa em "Um dia normal" com um p95 perto de 29 ms.

No dia de lançamentos, cerca de 15% das consultas estão desatualizadas, mais de sete vezes o limite. Um Cache cache-aside nunca fica sabendo de uma escrita: uma lista posta em cache logo antes de uma publicação é servida por até mais 5 minutos. Os pacotes populares são os mais lidos e os que mais publicam, então as cópias desatualizadas deles são as lidas milhares de vezes.

Um TTL mais curto estreita a janela, mas não a fecha. Com 30 segundos, cerca de 8% das consultas estão desatualizadas. Com 5 segundos, cerca de 2,0%, bem no limite, e o banco de dados agora reabastece toda lista popular a cada 5 segundos. Aumentar o TTL para uma hora sem write-through piora: cerca de 16%.

A outra primeira tentativa deixa a CDN de fora e manda os downloads direto ao S3. Ela custa menos que a referência, mas o p95 dela em "Um dia normal" fica em cerca de 109 ms, acima do alvo de 80 ms: metade das requisições agora espera o armazenamento de objetos.

A lição: guarde em cache o que nunca muda por quanto tempo quiser e, quando algo muda, grave o valor novo onde os leitores olham em vez de esperar o antigo expirar.

## O que o simulador deixa de fora

O simulador cobra a transferência de cada download como uma resposta pequena, não como um tarball real. Em um registro real, o tráfego de tarballs é medido em terabytes, e a transferência vira a maior parte da conta. Registros reais também fazem purge da cópia de uma lista de versões na CDN ao publicar; aqui as listas de versões não passam pela CDN.

## Coisas para tentar

- Apague a aresta da Publish API até o Redis e execute "Dia de lançamentos: uma onda de publicações".
- Depois defina o TTL do Cache em 5 segundos e execute de novo.
- Apague a CDN, ligue os gerenciadores de pacotes direto ao S3 e execute "Um dia normal".
