# Solução comentada

## Para onde vai a carga

A 4.000 rps, 70% são tiles: 2.800 por segundo. Eles são cacheáveis, e alguns tiles movimentados recebem a maioria das requisições, então uma CDN pode responder quase todos eles e o armazenamento de objetos vê só as falhas de cache. A CDN cobra por requisição e pelos bytes que envia, então 2.800 tiles por segundo também é para onde vai a maior parte do dinheiro.

Os outros 30% são rotas: 1.200 por segundo. Cada uma percorre 6 saltos do grafo de ruas com 3 ruas por cruzamento, cerca de 1.100 relações, então o banco de dados de grafos visita cerca de 1,3 milhão de relações por segundo. Depois cada rota chama o feed de trânsito. A 40 ms por chamada, 1.200 × 0,04 s mantém cerca de 48 chamadas em andamento, cada uma prendendo um slot do roteador. Isso é barato enquanto o feed responde. O perigo é um feed que para de responder: uma rota que espera cerca de 1 s por um feed morto prende seu slot 25 vezes mais tempo, e 1.200 rotas por segundo precisariam de cerca de 1.200 slots só para esperar.

## O design de referência

O Client carrega os tiles de uma CDN CloudFront com um TTL de 86.400 s (um dia), na frente do Amazon S3. As rotas passam por um AWS ALB até App Servers em Go, os roteadores, com 5 instâncias, o Timeout da chamada em 150 ms e o Circuit breaker com erros em 50%. Eles consultam um Graph Database Neo4j com 3 instâncias. Isso custa cerca de US$ 9.015 por mês: US$ 7.968 da CloudFront, cobrada por requisição a 2.800 buscas de tiles por segundo e pelos bytes que envia, US$ 552 do Neo4j, US$ 350 dos roteadores, US$ 121 do S3 e US$ 25 do ALB.

"Uma tarde normal" tem um p95 de cerca de 96 ms sem erros, e os roteadores ficam cerca de 23% ocupados.

"Horário de pico" aumenta o tráfego 2,5 vezes, a partir dos 15 segundos, durante 30 segundos. A CDN absorve os tiles extras e os roteadores têm espaço para as rotas extras: o p95 fica em cerca de 96 ms, sem erros.

"O feed de trânsito cai" para o feed a partir dos 20 segundos, durante 40 segundos, em uma execução de 90 segundos. As primeiras chamadas a ele estouram o timeout em 150 ms, e essas rotas recorrem às velocidades típicas. Em segundos a maioria das chamadas está falhando, o breaker abre e os roteadores param de chamar o feed: eles falham rápido. As rotas voltam mais rápido que o normal, com horários de chegada por velocidades típicas. O p95 fica em cerca de 73 ms, sem erros.

Não há desafio de custo neste problema: a conta da CDN domina, e todo design precisa servir os mesmos tiles.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com 3 roteadores, sem timeout de chamada e sem circuit breaker. Ela custa cerca de US$ 8.875 por mês. Ela recebe Aceito em "Uma tarde normal", com os roteadores cerca de 39% ocupados, e passa em "Horário de pico" com um p95 de cerca de 102 ms.

Quando o feed cai, cerca de 12,3% das requisições falham. Toda rota ainda espera pelo feed morto, cerca de 1 s antes de a chamada falhar, e prende um slot do roteador o tempo todo. Os slots acabam, as rotas novas ficam na fila atrás delas, e muitas falham. O feed era opcional no papel, mas os roteadores o trataram como obrigatório.

A questão é esta: uma dependência que é só um bônus precisa ser opcional na prática. Um timeout curto, um circuit breaker e um plano B (velocidades típicas) transformam a queda dela em respostas um pouco piores em vez de uma queda sua.

## O que o simulador deixa de fora

O próprio algoritmo de busca de rotas não é simulado: toda rota visita um número fixo de relações. As atualizações dos dados do mapa e a renderização dos tiles também ficam de fora. A precisão do horário de chegada não é pontuada, então um horário de chegada por velocidades típicas vale o mesmo que um ao vivo. A CDN cobra seu preço de transferência de dados sobre uma resposta pequena para cada tile, não sobre uma imagem de tile real.

## Coisas para testar

- Remova a CDN e envie os tiles direto para o Amazon S3. Compare o custo e o p95 com a referência.
- Mantenha o Timeout da chamada em 150 ms, mas defina o Circuit breaker com erros em 0 (desligado), depois execute "O feed de trânsito cai". Quanto o timeout sozinho economiza, e o que o breaker acrescenta?
- Reduza os roteadores para 3 instâncias com o timeout e o breaker ligados, e execute os três testes. É a capacidade extra ou o breaker que salva a queda?
