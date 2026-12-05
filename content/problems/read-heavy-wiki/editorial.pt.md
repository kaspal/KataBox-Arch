# Solução comentada

## Para onde vai a carga
A 4.000 requisições por segundo, cerca de 3.430 são leituras anônimas, 560 são leituras logadas e 8 são edições. Toda leitura sem cache é um slot de App Server mais uma leitura de 48 KB no banco de dados, e uma leitura desse tamanho leva ao banco de dados cerca de 1,75 vez o tempo de uma pequena.

As leituras são concentradas, e as notícias as concentram muito mais. Em "Uma pessoa famosa morre", o tráfego sobe 6 vezes por 30 segundos, para 24.000 requisições por segundo, e a popularidade se acentua para um Zipf de 1,3: um artigo fica com uma grande parte de todas as leituras. É o mesmo texto, enviado de novo e de novo.

As edições são poucas, mas caem nos artigos que as pessoas estão lendo. Em "Os editores correm para atualizar a notícia", as edições sobem 10 vezes, para 80 por segundo, as leituras logadas dobram, e a maior parte das duas atinge o artigo famoso. Esse é o teste de se os leitores veem o texto novo.

## O design de referência
Os leitores estão ligados só a uma CDN CloudFront, que encaminha as falhas de cache e as páginas logadas a um AWS ALB e 2 App Servers Node.js. Os App Servers leem através de um Cache Redis (cache-aside) na frente do PostgreSQL. Uma edição é gravada no primário do PostgreSQL e depois gravada no Redis (write-through). A CDN guarda uma página por 5 s, o máximo que a regra dos 5 segundos do enunciado permite, e tem "Agrupar misses (proteção contra stampede)" ligado, então os leitores que falham na mesma página juntos esperam uma única resposta da origem. Todos os outros cards estão nos padrões: o Redis tem 2 GB, espaço para cerca de 43.000 artigos de 48 KB, o que cobre os famosos.

Em "Uma noite normal" ele custa cerca de US$ 52.050 por mês: US$ 51.601 pela CDN, US$ 260 pelo PostgreSQL, US$ 140 pelos App Servers, US$ 25 pelo ALB e US$ 24 pelo Redis. O p95 fica em cerca de 41,9 ms, os App Servers ficam cerca de 32% ocupados e o banco de dados cerca de 11%. Cada camada fica com a sua parte:
- **A CDN responde as leituras anônimas.** As páginas delas são as mesmas para todos, então a borda responde quase todas. Elas nunca ocupam um slot de App Server.
- **O Redis responde as leituras logadas.** As páginas delas diferem, mas o texto do artigo não. O App Server monta a página em volta do texto vindo do Redis, e só o artigo raro que não está na memória chega ao banco de dados.
- **O write-through mantém o Redis atualizado.** Cache-aside sozinho nunca percebe uma edição: o Redis continuaria entregando o texto que leu antes da mudança até a entrada expirar. Gravar o texto novo no Redis logo depois do banco de dados significa que o próximo leitor o recebe.

"Uma pessoa famosa morre" roda com um p95 de cerca de 27,1 ms e sem erros; os App Servers sobem para cerca de 36% ocupados. "Os editores correm para atualizar a notícia" tem um p95 de cerca de 31,8 ms e nenhuma leitura desatualizada. O momento entre o commit no banco de dados e a escrita no Redis é de um ou dois milissegundos, bem dentro dos 5 segundos que o enunciado permite, e nenhuma cópia na CDN é mais velha que o seu TTL de 5 segundos.

A CDN é a maior parte da conta, porque cobra por cada requisição que responde e por cada byte que envia: páginas de 48 KB a 4.000 por segundo são a maior parte dos seus US$ 51.601. Essa é a troca: você paga por leitura na borda e, em troca, uma multidão lendo um artigo não custa quase nada aos seus servidores. Para o desafio de custo, há um design a cerca de 2% do custo da referência (US$ 869): sem CDN nenhuma, o ALB na frente de 8 App Servers Node.js, com o mesmo Redis e o mesmo PostgreSQL. O Redis já guarda o artigo famoso, então os App Servers só repassam o texto dele, e 8 deles carregam as 24.000 requisições por segundo a cerca de 38% ocupados. A meta é 50% do custo da referência. Ele passa aqui porque o simulador cobra os bytes que uma CDN envia, mas nem os bytes que os seus servidores enviam aos leitores nem a distância até os leitores longe da sua região; uma wiki real paga pelos dois, e é aí que uma CDN vale o preço (veja abaixo).

## Por que a primeira tentativa quebra
Uma primeira tentativa comum é um AWS ALB na frente de 3 App Servers Node.js, cada um lendo todo artigo do PostgreSQL. Ela custa cerca de US$ 495 por mês e passa em "Uma noite normal" com um p95 de cerca de 49,1 ms, mas os App Servers já ficam cerca de 51% ocupados e o banco de dados cerca de 44%.

"Uma pessoa famosa morre" a quebra. Seis vezes as leituras significam seis vezes as leituras no banco de dados, e seis vezes os slots de App Server segurados enquanto esperam. Os App Servers enchem e descartam requisições, e cerca de 57,4% das requisições falham, com um p95 de cerca de 240 ms. Quase todas essas leituras pediram o mesmo artigo: o banco de dados o leu de novo para cada uma delas.

Uma segunda tentativa é manter toda leitura no banco de dados, mas distribuir as leituras por réplicas de leitura. Com 8 App Servers e PostgreSQL mais 3 réplicas, ela custa cerca de US$ 1.625 por mês. Ainda falha em "Uma pessoa famosa morre" com cerca de 10,3% de erros.

A questão: quando a maioria das leituras é igual, responda a partir de uma cópia, o mais longe que a cópia puder ir. Páginas compartilhadas vão para a borda; texto compartilhado vai para a memória. Depois garanta que uma edição substitua a cópia, em vez de esperar que ela expire.

## O que o simulador deixa de fora
O purge da CDN a cada edição não é simulado: a referência guarda uma página na borda por no máximo 5 segundos em vez disso, e o simulador conta uma cópia mais velha como leitura desatualizada. A CDN é um único cache compartilhado com espaço ilimitado. A largura de banda dela é cobrada: a 48 KB por leitura, 4.000 leituras por segundo são cerca de 500 TB por mês, a US$ 0,085 por GB. A largura de banda dos seus servidores não é, embora uma origem real pague por ela a preços de transferência de dados para a internet; é por isso que o design do desafio sem CDN sai tão barato aqui. Uma wiki real também guarda em cache o HTML processado (não só o texto), mantém o histórico de cada revisão e trata conflitos de edição; nada disso é modelado aqui.

## Coisas para tentar
- Substitua o Redis por duas réplicas de leitura PostgreSQL e execute "Os editores correm para atualizar a notícia". Observe a carga do banco de dados.
- Remova a CDN, ligue os leitores ao ALB e adicione App Servers até "Uma pessoa famosa morre" passar. Compare a conta.
- Reduza o Redis pela metade, para 1 GB, e observe a carga do banco de dados em "Uma noite normal".
