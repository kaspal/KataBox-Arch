# Solução comentada

## Para onde vai a carga

As requisições são leves. 2.400 traços e 600 aberturas de quadro por segundo chegam ao Board service, que os salva ou lê no PostgreSQL. Um App Server Go com as 2 instâncias padrão fica cerca de 32% ocupado.

As conexões também são leves. 60.000 navegadores ocupam cerca de 20 KB cada da memória de um gateway, cerca de 1,2 GB no total, e uma instância Socket.IO mantém até 100.000 conexões.

A carga são as mensagens que os gateways enviam. Toda atualização vai para todos os outros no mesmo quadro. Com n pessoas em um quadro, cada uma recebe n − 1 atualizações por segundo, e o quadro custa n × (n − 1) mensagens por segundo: o custo cresce com o quadrado do tamanho do quadro, não com o número de pessoas. Em uma jornada de trabalho normal, quadros de 4 fazem cada conexão receber 3 atualizações por segundo: 60.000 × 3 = 180.000 mensagens por segundo. Uma instância Socket.IO envia 50.000.

O teste oculto "Dia de workshop: os quadros enchem" mantém as mesmas 60.000 pessoas, mas as coloca em quadros de 13: cada conexão recebe 12 atualizações por segundo, quatro vezes mais. Os gateways agora precisam enviar 720.000 mensagens por segundo.

## O design de referência

Os navegadores se conectam por um AWS NLB, que carrega WebSockets, a 3 cards de gateway Socket.IO de 7 instâncias cada. O mesmo Load Balancer envia as requisições ao Board service (Go, 2 instâncias), que salva traços e lê quadros no PostgreSQL e publica cada traço em um Pub/Sub Redis. Um serviço de relay (Go, 2 instâncias) o consome e repassa o traço em direção aos gateways do quadro.

Ele custa cerca de US$ 2.071 por mês: US$ 1.470 pelas 21 instâncias de gateway, US$ 260 pelo PostgreSQL, US$ 140 cada pelo Board service e pelo relay, US$ 36 pelo Pub/Sub Redis e US$ 25 pelo NLB. "Uma jornada de trabalho normal" passa com um p95 de cerca de 1,0 ms e sem erros.

Por que 21 instâncias: elas enviam até 21 × 50.000 = 1.050.000 mensagens por segundo. Em uma jornada de trabalho normal, cerca de 17% disso é usado; no workshop, 720.000 por segundo são cerca de 69%. "Dia de workshop: os quadros enchem" passa com um p95 de cerca de 1,0 ms e sem erros: nenhuma atualização espera.

Os gateways são dimensionados por mensagens, não por conexões: 21 instâncias poderiam manter 2.100.000 conexões, 35 vezes o necessário. Esse é o ponto do problema. A referência mantém todas as props do gateway no padrão; Mensagens por segundo representa o que uma instância consegue enviar.

Para o desafio de custo, um design de prova sai por cerca de US$ 1.441, 70% da referência. Ele roda 3 cards de gateway de 5 instâncias (750.000 mensagens por segundo, cerca de 96% usados no workshop), uma instância de Board service, uma instância de relay e Aurora PostgreSQL. Ele passa quase sem folga.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum dimensiona os gateways como você faria para um app de chat, por conexões: 60.000 cabem em uma instância, então 2 cards de 2 instâncias dão folga e sobrevivem à perda de um card. Todo o resto é igual. Ela custa cerca de US$ 881 por mês.

Ela passa em "Uma jornada de trabalho normal": 4 instâncias enviam até 200.000 mensagens por segundo, e são necessárias 180.000, então nada espera e o p95 fica em cerca de 1,0 ms. São 90% do que elas conseguem enviar, o que o dia normal não pune.

O workshop a quebra. 720.000 mensagens por segundo encontram 200.000 por segundo de capacidade de envio. As outras 520.000 por segundo esperam nas filas acumuladas dos gateways, e a fila acumulada só cresce: uma atualização espera atrás de tudo que veio antes dela. O p95 chega a cerca de 149.439 ms, mais de dois minutos, contra um limite de 150 ms. Nenhuma requisição falha e todo mundo continua conectado; cursores e traços só chegam minutos atrasados, o que, para um quadro branco, é o mesmo que quebrado.

Adicionar instâncias resolve, mas só se forem suficientes: 2 cards de 7 (700.000 por segundo) ainda ficam para trás, com um p95 de cerca de 1.635 ms. 3 cards de 5 (750.000 por segundo) passam, com pouca folga. As 21 da referência mantêm cerca de 30% de reserva para quadros ainda maiores.

## O que o simulador deixa de fora

Aqui toda conexão recebe a taxa média da plataforma; quadros reais variam, e um quadro enorme (uma reunião geral da empresa com centenas de pessoas) também deixaria o próprio gateway quente, e é por isso que sistemas reais espalham os espectadores de um quadro grande por vários gateways e descartam ou mesclam atualizações de cursor quando um quadro está lotado. Clientes reais também limitam as próprias atualizações de cursor sob carga. O trabalho do relay de descobrir quais gateways têm os espectadores de um quadro, e a ordem dos traços em um quadro, não são simulados. A memória dos gateways e a CPU deles para TLS e heartbeats também ficam de fora.

## Coisas para tentar

- Execute "Dia de workshop: os quadros enchem" na referência com 2 cards de 7 instâncias. Até onde vai o p95?
- Mova as 21 instâncias para um único card. O que muda no workshop, e o que mudaria se esse card falhasse?
- Na primeira tentativa, aumente só um card de gateway para 10 instâncias. A fila acumulada some?
