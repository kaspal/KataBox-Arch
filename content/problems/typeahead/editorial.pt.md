# Solução comentada

## Para onde vai a carga

Cada uma das 6.000 requisições/s é uma leitura, e elas são muito desiguais. Com Zipf 1,1 sobre 200.000 prefixos, alguns prefixos curtos, como letras sozinhas, recebem uma fatia grande de todas as teclas. O Search index coloca cada chave em um shard, e a mesma chave sempre cai no mesmo shard. Então o prefixo mais quente manda toda a carga dele para um shard enquanto os outros ficam quase ociosos. Mais shards espalham chaves diferentes para mais longe, mas nunca dividem uma chave quente. A resposta para um prefixo popular quase não muda em uma hora, que é exatamente para o que serve um cache.

## O design de referência

Um Load Balancer espalha o tráfego por 3 App Servers Go. Cada App Server consulta primeiro um Redis Cache chamado "prefixes" (2 GB, TTL de uma hora). Um acerto de cache encerra a requisição. Uma falha de cache pergunta ao Elasticsearch, com 4 shards, e preenche o cache.

Isso custa cerca de US$ 759 por mês e tem p95 perto de 18 ms em todos os testes. Quase todo prefixo é respondido pelo cache, então o índice vê só um fluxo fino de prefixos raros, espalhado por igual pelos shards.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é os mesmos App Servers chamando o Elasticsearch com 12 shards a cada tecla. Parece generoso, mas mesmo em um dia normal os prefixos mais populares se amontoam em um shard. Esse shard satura, as threads dos App Servers esperam atrás dele, e cerca de 42% das requisições falham.

Os testes ocultos pioram a situação. "Todo mundo digita a mesma coisa" triplica o tráfego por 20 s e deixa os prefixos quentes muito mais quentes (Zipf 1,5), então o shard quente recebe ainda mais da carga. "O índice é reconstruído" soma 200 ms a toda requisição ao Search por 40 s, o que sozinho já passa muito do limite de 60 ms quando toda tecla chega ao índice. Com o cache na frente, os dois testes só atingem as poucas falhas de cache, e o p95 não se mexe.

## Coisas para testar

- Remova o Cache da referência e mude o número de shards de 4 para 12. Observe o shard mais ocupado, não a média.
- Reduza o TTL para um minuto e compare a taxa de acerto e o p95.
- Diminua o Cache e encontre o tamanho em que as falhas de cache começam a chegar ao índice em grande número.
