# Solução comentada

## Para onde vai a carga

A 15.000 requisições/s, cerca de 14.985 são verificações de chave e só cerca de 15 são revogações. Um membro PostgreSQL atende 100 consultas ao mesmo tempo, a cerca de 5 ms cada, umas 20.000 por segundo, então um membro aguenta um dia normal. Um lançamento que triplica o tráfego por 25 segundos envia 45.000 verificações por segundo, mais do que dois membros conseguem responder. As 200.000 chaves de 1 KB somam cerca de 200 MB, então um Cache com os 2 GB padrão guarda todas elas.

Velocidade é fácil com um Cache. A parte difícil é quanto tempo uma chave em cache pode viver, porque uma chave revogada continua funcionando até sua cópia em cache expirar.

## O design de referência

Um Load Balancer AWS ALB envia cada verificação para um Go App Server, a Key check API, com 8 instâncias. Ele lê primeiro um Cache Redis, com o TTL em 2 segundos; uma falha de cache lê um único banco de dados PostgreSQL e preenche o Cache. As revogações gravam nesse banco de dados. Isso custa cerca de US$ 869 por mês, com um p95 perto de 24 ms e quase nenhuma verificação desatualizada em um dia normal.

As props que mudaram:

- **Instâncias do App Server: 8** (padrão 2). Cada instância tem 64 slots, então 8 dão 512. Durante o teste do lançamento elas ficam cerca de metade ocupadas, o que deixa espaço para os slots presos enquanto uma falha de cache espera o banco de dados.
- **TTL do Cache: 2 segundos** (padrão 300). Esta é a lição. Mesmo com 2 segundos, as chaves mais usadas são lidas milhares de vezes por preenchimento, então o banco de dados fica abaixo de um terço ocupado em um dia normal. Uma chave revogada pode ser aceita por no máximo 2 segundos.

"O lançamento de um cliente triplica o tráfego" triplica as chegadas a partir do segundo 20, por 25 segundos. O Cache responde a maioria das verificações, o banco de dados fica abaixo da metade ocupado ao longo da execução, e o p95 fica em cerca de 24 ms, sem erros.

"Um vazamento: todos rotacionam suas chaves" multiplica as revogações por 20, para cerca de 300 por segundo. Mais verificações caem em uma chave entre sua revogação e o fim da vida da sua cópia em cache. Com um TTL de 2 segundos, cerca de 0,3% das verificações são desatualizadas, um décimo do limite de 3%. Com 5 segundos são cerca de 1%, e com 10 segundos cerca de 1,4%. Com 30 segundos são cerca de 4,9%, e com os 300 segundos padrão cerca de 7,6%: os dois falham.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum não tem Cache: o mesmo Load Balancer e as 8 instâncias Go, lendo um primário PostgreSQL e uma réplica de leitura unidos por uma aresta Replicate, para que as leituras se espalhem pelos dois. Custa cerca de US$ 1.105 por mês e passa em "Um dia normal" com um p95 perto de 29 ms. Toda verificação é uma consulta, e cada membro fica cerca de metade ocupado.

Ela passa também no teste do vazamento: sem cópias em cache, quase nada fica desatualizado. É no lançamento que ela quebra. 45.000 consultas por segundo são mais do que as 40.000 dos dois membros, as consultas esperam, os slots do App Server enchem enquanto elas esperam, e cerca de 22% das requisições falham, com um p95 perto de 164 ms. Uma segunda réplica custaria mais US$ 260 por mês e ainda deixaria o banco de dados carregando todas as verificações.

A lição: um Cache transforma um pico de chamadas em um pico de acertos de cache, não de consultas ao banco de dados. O preço é a desatualização, e o TTL é quanto dela você aceita.

## O que o simulador deixa de fora

Serviços de chaves reais muitas vezes enviam as revogações para os gateways, ou apagam a chave em cache quando ela é revogada, para que o Cache nunca mais a sirva. O Cache cache-aside do simulador não invalida em uma escrita: só o TTL limita quanto tempo uma cópia antiga vive, e esse é o compromisso que este problema mede.

## Coisas para testar

- Volte o TTL para 300 segundos e rode "Um vazamento: todos rotacionam suas chaves".
- Apague o Cache e rode "O lançamento de um cliente triplica o tráfego".
- Defina o TTL em 1 segundo e observe a carga do banco de dados em um dia normal.
