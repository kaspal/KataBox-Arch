# Solução comentada

## Para onde vai a carga

A 12.000 requisições/s com 95% de leituras, cerca de 11.400 requisições/s são redirecionamentos e cerca de 600 são links novos. As leituras são o problema todo, e são muito desiguais: com Zipf 1,1 sobre 10 milhões de links, uma pequena fatia de links quentes recebe a maioria dos cliques. Esse formato é exatamente o que um cache resolve. Se a maioria dos redirecionamentos termina no cache, o banco de dados vê apenas as falhas de cache e as escritas, e as threads do App Server passam muito menos tempo esperando por ele.

## O design de referência

Um Load Balancer (NGINX) distribui o tráfego entre 8 App Servers em Go. Cada App Server consulta primeiro um Cache Redis de 8 GB. Um acerto encerra a requisição; uma falha de cache lê o PostgreSQL e preenche o cache. 8 GB comportam cerca de 8 milhões de entradas de 1 KB, muito mais que o conjunto quente. O PostgreSQL roda como um principal e uma réplica ligados por uma aresta Replicate, com um tempo de failover de 10 segundos. As leituras se distribuem entre os dois membros; as escritas vão para o principal.

Isso custa cerca de US$ 1.203 por mês e tem um p95 perto de 22 ms em um dia normal. Ele absorve o pico viral. Quando o principal cai, cerca de 1,1% das requisições falham enquanto o failover acontece; depois a réplica é promovida e o tráfego se recupera.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um Load Balancer, 4 App Servers em Go e um único banco de dados PostgreSQL, sem cache e sem réplica. Ela passa nos dois testes visíveis com um p95 perto de 29 ms, então parece pronta.

Os testes ocultos encontram duas falhas. "Um link viraliza" envia 4 vezes o tráfego durante 15 segundos, com um limite de p95 de 120 ms. Cada clique cai no único banco de dados, ele satura, as threads do App Server se acumulam atrás dele, e cerca de 39% das requisições falham. "O banco de dados principal cai" derruba o principal SQL aos 30 segundos e permite até 2% de erros. Sem réplica, não há nada para promover, e a partir daí toda requisição que precisa do banco de dados falha: cerca de 50% da execução inteira.

## Coisas para testar

- Apague a réplica e execute "O banco de dados principal cai" de novo. Depois reduza o tempo de failover e compare a taxa de erros.
- Reduza o Cache para 1 GB e observe a taxa de acertos e o p95 em "Um link que todos clicam".
- Remova App Servers um de cada vez e encontre a menor quantidade que ainda sobrevive ao pico viral.
