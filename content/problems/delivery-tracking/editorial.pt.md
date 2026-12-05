# Solução comentada

## Para onde vai a carga

Quase todo o tráfego é de escritas: 9.600 atualizações de posição por segundo contra 400 leituras. Cada escrita é minúscula, algumas centenas de bytes, e cada uma substitui o último valor do seu pedido. Ninguém lê uma posição antiga, e o histórico é guardado em outro lugar. Então o armazenamento precisa receber muitas sobrescritas pequenas rapidamente. Ele não precisa de linhas duráveis, índices nem transações.

A outra metade é a entrega. 40.000 clientes acompanham cada um um entregador, e cada um recebe uma nova posição a cada 4 segundos: 40.000 ÷ 4 = 10.000 envios por segundo. Cada atualização vai para exatamente uma conexão. Isso é fácil para os gateways: duas instâncias Socket.IO aguentam até 200.000 conexões e enviam 100.000 mensagens por segundo com as configurações padrão.

O teste oculto multiplica tudo por 2,5 por 30 segundos: 24.000 escritas e 25.000 envios por segundo.

## O design de referência

O Client passa por um AWS ALB. As atualizações de posição e as aberturas de tela chegam a 4 App Servers Go, que gravam cada posição em um Cache Redis usado como armazenamento, e a leem de volta de lá. As conexões WebSocket dos clientes passam pelo mesmo ALB até um único cartão WebSocket Gateway Socket.IO com as 2 instâncias padrão. Não há banco de dados SQL.

Custa cerca de US$ 451 por mês: US$ 280 pelos App Servers, US$ 140 pelo gateway, US$ 25 pelo ALB e US$ 6 pelo Redis. "Um jantar em dia de semana" tem um p95 de cerca de 15,3 ms, com os App Servers cerca de 28% ocupados e o Redis cerca de 11%. Todos os clientes continuam conectados.

"Chuva numa sexta à noite" passa sem erros e com o mesmo p95 de cerca de 15,3 ms. Os App Servers chegam a cerca de 49% de ocupação e o Redis a cerca de 19%. Uma escrita em memória leva cerca de 0,01 ms, então uma escrita quase não segura o slot do App Server além do trabalho do próprio App Server.

Duas props diferem do padrão:
- **Instâncias de App Server 4** (padrão 2). Com 2, o pico enche todos os slots: cerca de 20,5% das requisições falham.
- **Memória do Redis 0,5 GB** (padrão 2 GB). 40.000 posições de 0,2 KB dão cerca de 8 MB, então o padrão estaria pagando por memória que ninguém usa.

Para o desafio de custo, um design de prova fica em 69% do custo da referência, abaixo da meta de 70%. Ele mantém a mesma forma com menos folga: 3 App Servers e uma única instância de gateway.

## Por que a primeira tentativa quebra

A primeira tentativa óbvia guarda as posições onde ficam os pedidos: a mesma borda e o mesmo gateway, 4 App Servers Go, e PostgreSQL tanto para as escritas quanto para as leituras. Custa cerca de US$ 705 e passa em "Um jantar em dia de semana" com um p95 de cerca de 24,6 ms, mas o PostgreSQL já fica cerca de 64% ocupado e os App Servers cerca de 53%.

"Chuva numa sexta à noite" falha com cerca de 26,5% de erros e um p95 de cerca de 155 ms. O PostgreSQL chega a cerca de 82% de ocupação e a fila dele cresce. Cada App Server mantém o seu slot até a sua escrita responder, então as escritas lentas prendem a camada de App Servers, que fica sem slots e descarta requisições.

Dividir o PostgreSQL em 2 shards não resolve. Custa cerca de US$ 965, acima do orçamento, e ainda falha no pico com cerca de 17,3% de erros: o banco de dados fica só 46% ocupado, mas cada escrita ainda segura um slot de App Server por milissegundos em vez de microssegundos.

A lição é esta: um fluxo de sobrescritas pequenas em que só o último valor importa pertence à memória, não a um banco de dados feito para guardar cada linha. E quando cada atualização tem um único leitor, envie-a pela conexão desse leitor em vez de fazer o leitor perguntar de novo e de novo.

## O que o simulador deixa de fora

O Redis aqui é um armazenamento sem persistência: se ele morre, as posições somem até a próxima atualização de cada entregador alguns segundos depois, o que é aceitável para esses dados, mas não seria para pedidos. Essa falha não é testada. Os envios são modelados como uma taxa por conexão; o simulador não roteia cada atualização para o gateway do próprio cliente, o que em um sistema real precisa de um canal pub/sub ou de uma consulta de quem segura qual conexão. Redes móveis derrubando conexões, o agrupamento de GPS e o histórico da viagem não são simulados.

## Coisas para experimentar

- Defina os App Servers com 2 instâncias e rode o teste oculto. Qual cartão cede primeiro?
- Substitua o Redis pelo PostgreSQL e adicione App Servers até o pico passar. Compare o custo com a referência.
- Remova a segunda instância do gateway de WebSocket. As 40.000 conexões ainda cabem, e quanto espaço sobra para os envios?
