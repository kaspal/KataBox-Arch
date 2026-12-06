# Solução comentada

## Para onde vai a carga

A 4.000 requisições por segundo, 2.800 são visualizações do mapa de assentos, 1.000 são reservas e 200 são compras. Os mapas de assentos são a parte pesada: cada um é uma leitura de 64 KB, e uma leitura desse tamanho no banco de dados leva cerca do dobro de uma pequena. Quando uma turnê de estádios começa a ser vendida, o tráfego sobe 4 vezes por 30 segundos: 11.200 leituras de mapa de assentos por segundo.

As reservas são leves, mas disputam entre si. 30% delas, 300 por segundo, são para 20 assentos da primeira fila: 15 por segundo para cada assento. Em "Todo mundo clica na primeira fila" as reservas sobem 3 vezes, e 45 reservas por segundo atingem cada um desses assentos. Uma leitura e uma escrita no Redis levam bem menos de um milissegundo cada, mas as idas e voltas do App Server ficam entre elas, então duas reservas muitas vezes leem "livre" antes de qualquer uma gravar.

Uma reserva também tem um tempo de vida. Ela precisa sumir sozinha depois de 10 minutos se o fã não pagar, sem ninguém limpar. É para isso que serve um armazenamento em memória com expiração, e é por isso que as reservas nunca tocam o banco de dados: o banco de dados só vê as compras.

## O design de referência

Um AWS ALB envia os fãs para 6 App Servers Go. As reservas vivem em um Cache Redis com um TTL de 600 s e "Escritas condicionais (verificar e gravar em um passo)" ligado. Os mapas de assentos e os pedidos vivem no PostgreSQL, ligado com Replicar a um segundo card PostgreSQL que atende leituras. Isso custa cerca de US$ 989 por mês: US$ 520 pelos dois cards PostgreSQL, US$ 420 pelos App Servers, US$ 25 pelo ALB e US$ 24 pelo Redis.

Cada escolha responde a um problema:
- **A reserva é um único passo atômico.** Com escritas condicionais, a reserva é `SET seat:<id> <fan> NX EX 600`: o Redis define a chave só se ela não existir, e lhe dá uma expiração de 10 minutos no mesmo comando. Quando dois fãs clicam no mesmo assento, um fica com ele e o outro ouve que ele acabou de ser pego. Nada de reservas duplas, e nada de job de limpeza: uma reserva não paga expira sozinha.
- **O TTL é a duração da reserva.** Ele é aumentado dos 300 s padrão para 600 s porque o enunciado dá aos fãs 10 minutos para pagar.
- **A réplica divide os mapas de assentos.** As leituras de mapa de assentos se espalham pelo primário e pela réplica, então cada um recebe cerca de metade. As compras continuam indo para o primário. Uma réplica copia o primário cerca de 50 ms atrasada, então cerca de 8% das leituras de mapa de assentos em uma hora normal perdem a mudança mais recente. Isso é aceito: o mapa é uma indicação, e a reserva decide.

Em "Uma hora normal de vendas" o p95 é de cerca de 39,5 ms, sem erros, e cada banco de dados fica cerca de 18–19% ocupado. "Uma turnê de estádios começa a ser vendida" os leva a cerca de 45–48% ocupados, com o mesmo p95 e sem erros. "Todo mundo clica na primeira fila" tem um p95 de cerca de 35,8 ms e nenhuma reserva dupla.

O ajuste mostrou que as duas partes da resposta para o mapa de assentos são necessárias:
- Sem a réplica, até 12 App Servers reprovam na turnê: cerca de 19,5% de erros, porque o único banco de dados descarta leituras.
- Com a réplica mas 4 App Servers, a turnê reprova com cerca de 3,7% de erros: cada requisição segura um slot de App Server enquanto espera sua leitura de 64 KB, e 4 servidores ficam sem slots.

Para o desafio de custo, um design de prova fica em 77% do custo da referência, abaixo da meta de 80%. Ele mantém a mesma forma, as escritas condicionais e a réplica, com 5 App Servers, um Redis de 0,5 GB e Aurora PostgreSQL no lugar de PostgreSQL nos dois cards de banco de dados.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos App Servers e Redis com um TTL de 600 s, mas com as escritas condicionais desligadas e um único card PostgreSQL. A reserva lê a chave e, se estiver vazia, a grava. Custa cerca de US$ 729 por mês e passa em "Uma hora normal de vendas" com um p95 de cerca de 39,5 ms. O banco de dados já fica cerca de 37% ocupado.

"Todo mundo clica na primeira fila" a quebra. Os erros dela são 0, mas 4.262 assentos da primeira fila são reservados duas vezes em um minuto: pares de fãs que leram "livre" e gravaram "meu". O teste não permite nenhum, porque cada um deles é um fã cobrado por um assento pelo qual outra pessoa também está pagando.

"Uma turnê de estádios começa a ser vendida" também a quebra. O único banco de dados não consegue atender 11.200 leituras de mapa de assentos por segundo; os App Servers enchem esperando por ele, e cerca de 25,5% das requisições falham, com um p95 de cerca de 349 ms.

A questão é esta: uma reserva é um lock temporário em um assento. Pegue-o com um único comando atômico que também define sua expiração, em um armazenamento feito para chaves de vida curta, e guarde o banco de dados para o que precisa durar: o pedido.

## O que o simulador deixa de fora

A expiração da reserva não é simulada: o TTL decide quando uma reserva real some, mas nenhum teste espera 10 minutos. Um único nó Redis é um ponto único de falha para todas as reservas à venda; a venda de ingressos real roda um Redis replicado, e alguns designs gravam a reserva também no banco de dados. As compras aqui não conferem se a reserva ainda pertence ao comprador no momento da escrita, e um provedor de pagamentos não faz parte da rota. Salas de espera que dosam a entrada dos fãs na venda ficam de fora.

## Coisas para testar

- Desligue as escritas condicionais na referência e rode "Todo mundo clica na primeira fila". Conte as reservas duplas.
- Remova a réplica da referência e rode "Uma turnê de estádios começa a ser vendida". Depois adicione App Servers e rode de novo.
- Baixe os App Servers para 4 e rode a turnê com a réplica no lugar. Observe qual card enche primeiro.
