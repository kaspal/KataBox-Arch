# Solução comentada

## Para onde vai a carga

No pico, chegam 5.940 leituras de avatar por segundo e só 60 uploads. Os uploads são a parte fácil: cada um é uma escrita de 1 MB e um job de redimensionamento, e uma fila deixa alguns Workers cuidarem deles no próprio ritmo.

As leituras são a carga real. Elas são minúsculas, se repetem o tempo todo, e cada uma é a mesma resposta para todo mundo até o dono enviar uma foto nova. O armazenamento de objetos consegue servi-las, mas neste modelo um card S3 tem cerca de 1.000 slots de requisição, e cada leitura segura um por cerca de 50 ms ou mais. Em um dia normal, só as leituras mantêm o S3 cerca de 36% ocupado, então ele chega ao máximo perto de 16.500 leituras por segundo. É bastante para um dia normal e não é suficiente para uma manhã que traz 3,5 vezes as leituras.

## O design de referência

O Client envia as leituras de avatar a uma CDN (CloudFront, com os valores padrão) cuja origem é o S3. A maioria das leituras é respondida na borda em poucos milissegundos. Uma falha de cache vai ao S3, e a borda guarda uma cópia quando o S3 responde, então o próximo a ver aquele avatar recebe um acerto. Os uploads seguem o próprio caminho: um Load Balancer (AWS ALB), uma Upload API Go com as 2 instâncias padrão, o original gravado no S3 e um job publicado em uma Queue SQS. Quatro instâncias de Celery Resizer com a concorrência padrão de 8 pegam os jobs; o tempo de serviço delas está em 150 ms porque recortar e redimensionar uma foto de 1 MB é mais lento que a tarefa padrão de 100 ms do Worker. Elas ficam cerca de 44% ocupadas em um dia normal.

O design custa cerca de US$ 19.723 por mês. A maior parte é a CDN, cerca de US$ 16.939: toda leitura é uma requisição de CDN a US$ 1,00 por milhão neste modelo, e a CDN também cobra os bytes que envia, a US$ 0,085 por GB. O S3 cai para cerca de US$ 2.154: os uploads e as leituras em que a CDN falha. O p95 fica em cerca de 61 ms.

Por que 61 ms e não 5? A CDN não acerta o que ninguém pediu ultimamente. Com 10 milhões de avatares, uma cauda longa deles só é vista de vez em quando, e essas leituras ainda vão ao S3. O S3 fica cerca de 4% ocupado em vez de 36%, então mais ou menos uma leitura em nove ainda chega a ele, o bastante para colocar o p95 na latência do S3. Tudo bem: o alvo é 200 ms, e o que importa é que o S3 não carrega mais os avatares populares.

"O pico da manhã" envia 3,5 vezes o tráfego por 20 segundos, a partir dos 20 segundos. Uma CDN não tem limite de slots neste modelo, então os avatares populares não custam nada a mais à origem; o S3 sobe para cerca de 8% ocupado, e o p95 fica perto de 62 ms, sem erros. "Uma CDN nova começa vazia" executa o dia normal com a CDN fria. Toda primeira leitura de um avatar falha no cache, o S3 fica cerca de 10% ocupado enquanto a borda enche, e o p95 fica em cerca de 98 ms, ainda abaixo do alvo.

O TTL da CDN fica na hora padrão. Avatares nunca mudam no lugar: um upload novo é salvo com um novo nome de arquivo e o app aponta para ele, então uma cópia em cache nunca está desatualizada. Nestes testes de 60 segundos, um TTL mais longo não muda nada que dê para medir.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum liga o Client direto ao S3 para os avatares, com o mesmo caminho de upload. Ela custa só cerca de US$ 9.786 por mês, porque uma leitura no S3 custa US$ 0,40 por milhão contra US$ 1,00 da CDN; os bytes custam mais ou menos o mesmo em qualquer um dos dois (US$ 0,09 por GB a partir do S3, US$ 0,085 a partir do CloudFront). Ela passa em "Um dia normal" com um p95 de cerca de 140 ms, e no teste da CDN fria do mesmo jeito, já que não tem CDN para aquecer.

O pico da manhã a quebra. Cerca de 20.800 leituras por segundo chegam ao S3, mais do que os seus 16.500 ou algo assim. Os slots dele enchem, a fila enche atrás deles, e o S3 começa a descartar leituras: cerca de 12,8% de todas as requisições do teste falham, e o p95 chega a cerca de 356 ms. Toda página mostra fotos quebradas enquanto o pico durar.

A lição: um arquivo pequeno lido em toda página se encaixa perfeitamente na borda. A CDN responde as repetições, então o armazenamento de objetos só vê as primeiras leituras e a cauda longa, e uma onda de leitores não chega mais a ele.

## O que o simulador deixa de fora

A transferência de dados é cobrada a preço de tabela: US$ 0,085 por GB enviado a partir do CloudFront, US$ 0,09 por GB lido direto do S3. CDNs reais vendem grandes volumes de transferência com desconto, o que puxa o custo ainda mais a favor da referência. O cache do navegador também não é modelado: apps reais guardam os avatares no dispositivo, o que elimina muitas leituras antes mesmo de chegarem à CDN.

## Coisas para tentar

- Ligue o Client tanto à CDN quanto ao S3 e veja as leituras se dividirem: metade delas pula a borda, e o pico volta a doer.
- Execute o design ingênuo com o tráfego a 2,5 vezes e descubra onde o S3 começa a descartar leituras.
- Coloque a CDN também na frente da Upload API. Uploads não vão para cache, então passam direto para o Load Balancer: a CDN pode ser a única porta de entrada.
