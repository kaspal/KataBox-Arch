# Solução comentada

## Para onde vai a carga

30.000 consultas por segundo terminam todas em uma leitura da tabela de IP. A tabela nunca muda enquanto o serviço roda, então não há nada para manter sincronizado: toda cópia é tão boa quanto qualquer outra. Isso deixa as cópias baratas, e as perguntas reais são de quantos App Servers você precisa e onde as cópias ficam.

Com duas regiões e o DNS espalhando quem chama entre elas, cada região carrega cerca de 15.000 rps em um dia normal. Os testes ocultos tiram esse conforto. Na hora mais movimentada o tráfego dobra para 60.000 rps, então cada região recebe 30.000. Quando uma região apaga, a que sobra recebe todos os 30.000 rps. De um jeito ou de outro, uma região precisa conseguir carregar sozinha o pico normal inteiro.

## O design de referência

O DNS Route 53, com TTL de 30 s, espalha quem chama entre duas regiões, us-east e eu-west. Cada região tem seu próprio AWS ALB, App Servers Go com 6 instâncias e um Redis Cache com 2 GB de memória e TTL de 0, para que as entradas nunca expirem. Cada Cache guarda a tabela de IP inteira, e cada App Server lê só do Cache da própria região. Isso custa cerca de US$ 1.256 por mês: US$ 420 de App Servers por região, cerca de US$ 317 pelo Route 53 (cobrado por consulta, e 30.000 consultas por segundo somam), US$ 25 por ALB e US$ 24 por Redis Cache.

Em "Um dia normal" o p95 é de cerca de 19,8 ms sem erros, e os App Servers ficam cerca de 28% ocupados.

"A hora mais movimentada da semana" dobra o tráfego a partir dos 15 segundos, por 30 segundos. Cada região agora carrega o que uma região carregaria sozinha, e o p95 fica em cerca de 19,4 ms sem erros.

"Uma região apaga" desliga a us-east aos 30 segundos, pelo resto de uma execução de 120 segundos. Este teste permite 8% de erros, 92% de disponibilidade e um p95 de 1.000 ms. Cerca de 0,83% das requisições falham, todas nos primeiros 2 segundos mais ou menos: até os health checks do DNS perceberem, metade das requisições a cada segundo ainda vai para a região apagada. Depois todo mundo é mandado para a eu-west, que carrega a carga inteira sozinha, porque cada região foi dimensionada para tudo.

Há espaço para economizar. Um design com 4 instâncias de App Server por região e Caches de 0,5 GB passa em todos os testes por cerca de três quartos do custo da referência: a tabela ainda cabe, e 4 instâncias ainda conseguem carregar a carga inteira sozinhas. O desafio de custo pede que você chegue a 75% da referência ou menos.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é uma região, us-east, com um AWS ALB, App Servers Go com 4 instâncias e um Redis Cache. Custa cerca de US$ 329 por mês e passa em "Um dia normal" com p95 de cerca de 18,3 ms. Mas os App Servers já ficam cerca de 85% ocupados.

Em "A hora mais movimentada da semana" o tráfego dobra e não sobra folga: os App Servers saturam e cerca de 27,3% das requisições falham. Em "Uma região apaga" é pior. A partir dos 30 segundos toda requisição falha, porque não há outro lugar para ir, e a execução termina com cerca de 74,9% de erros.

A lição é esta: um conjunto de dados pequeno e somente leitura é barato de copiar. Coloque uma cópia completa na memória em cada região, dimensione cada região para carregar todo mundo e deixe o DNS com health checks mover quem chama. Perder uma região passa a custar segundos, não o serviço.

## O que o simulador deixa de fora

Como a tabela de IP é atualizada, uma carga semanal de arquivo em cada Cache, não é simulado. Nem o cache dos resolvers além do modelo de TTL: resolvers reais às vezes guardam uma resposta por mais tempo do que deveriam. O Route 53 aqui faz round-robin entre as regiões saudáveis; anycast e roteamento por latência não são modelados, nem a distância de rede de quem chama até uma região, já que quem chama fica fora das duas regiões.

## Coisas para testar

- Reduza o TTL do DNS para 10 s e execute "Uma região apaga" de novo. Observe quantas requisições ainda falham antes de quem chama se mover.
- Reduza cada região para 3 instâncias de App Server e execute a hora mais movimentada. Encontre o menor número que ainda passa em todos os testes.
- Remova a região eu-west e execute "Uma região apaga". Compare os erros com o design de duas regiões.
