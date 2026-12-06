# Solução comentada

## Para onde vai a carga

Com 6.000 requisições/s, cerca de 5.400 são leituras e 600 são escritas; distribuídas entre três regiões, cada uma serve cerca de 2.000 por segundo.

Uma leitura local leva cerca de 10 ms: os 5 ms do Go mais os 5 ms do PostgreSQL. Uma escrita vinda de uma região sem o primário atravessa duas vezes, 70 ms em cada sentido, cerca de 150 ms no total. Cerca de 400 escritas por segundo atravessam, uns 6,7% das requisições, mais de 5%, então o p95 é uma delas: cerca de 150 ms, dentro de 250 ms. Cada uma segura um slot do App Server o tempo todo, então essas regiões ficam duas vezes mais ocupadas.

Capacidade é fácil. A parte difícil é que uma região inteira pode falhar de uma vez.

## O design de referência

O DNS Route 53, com TTL de 30 s, distribui os clientes entre três regiões: us-east, eu-west e ap-south. Cada uma tem um AWS ALB, um App Server Go com 2 instâncias e um membro PostgreSQL. O primário fica em us-east, e os membros em eu-west e ap-south são réplicas ligadas a ele com conexões Replicar. Isso custa cerca de US$ 1.338 por mês, dos quais o DNS é cerca de US$ 62, com um p95 de cerca de 155 ms.

Cerca de 8% das leituras são desatualizadas em um dia normal, porque as réplicas estão 50 ms atrás; o problema só avalia a desatualização durante o isolamento.

"A região do primário fica fora do ar" perde a região inteira que tem o primário do banco de dados aos 30 segundos, de vez, em uma execução de 120 segundos. Ele permite 8% de erros, 92% de disponibilidade e um p95 de 1 s. O teste encontra essa região sozinho. O DNS continua mandando um terço do tráfego para lá até os health checks perceberem, 2 a 4 segundos depois, e essas requisições falham, junto com as que estavam em andamento. As escritas falham até uma réplica ser promovida, depois do tempo de failover padrão do PostgreSQL de 30 segundos. Cerca de 3% das requisições falham no total, e o p95 das respondidas é de cerca de 43 ms.

"A região do primário fica isolada por 20 s" separa essa região a partir dos 20 segundos, por 20 segundos: ela continua rodando, mas nada atravessa a fronteira dela. Ele tem os mesmos limites, mais no máximo 10% de leituras desatualizadas. As requisições mandadas para lá falham até o roteamento saber do isolamento, e então o DNS manda todo mundo para as outras duas regiões. As leituras continuam a partir das réplicas delas. O primário está vivo, só fora de alcance, então nada é promovido, e as escritas falham até o isolamento acabar. Cerca de 4,3% das requisições falham, e cerca de 6,6% das leituras são desatualizadas.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é uma região, us-east, com duas zonas de disponibilidade, cada uma com um App Server Go de 3 instâncias e um membro PostgreSQL: o primário em uma, a réplica dele na outra. Custa cerca de US$ 1.028 por mês e passa em "Um dia normal" com um p95 de cerca de 32 ms.

Quando a região dela fica fora do ar, não sobra nada: cerca de 75% de erros, toda requisição a partir dos 30 segundos. O isolamento é igualmente ruim. Os clientes e o DNS estão fora da região, então durante 20 dos 60 segundos nenhuma requisição entra: cerca de 33% de erros. As zonas protegem você da falha de um data center, não da falha de uma região.

## O que o simulador deixa de fora

O simulador não guarda respostas DNS em cache quando roteia: toda requisição segue a resposta atual. Clientes reais guardam uma resposta pelo TTL, então fazem muito menos consultas, mas também continuam indo para uma região morta até ele expirar. A conta considera esse cache: só cerca de 1 requisição em 100 é cobrada como consulta. Escrever em todas as regiões ao mesmo tempo (multi-primário com resolução de conflitos) não é simulado, e os dados enviados entre regiões não são cobrados.

## Coisas para experimentar

- Faça do membro de eu-west o primário e execute os dois testes ocultos de novo. Eles seguem o primário onde quer que ele esteja.
- Apague ap-south e execute "A região do primário fica fora do ar". Sobra então uma região para levar todo o tráfego.
- Acrescente um Cache Redis em cada região e observe as leituras desatualizadas no teste de isolamento.
