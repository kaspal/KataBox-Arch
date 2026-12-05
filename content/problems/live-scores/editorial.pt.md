# Solução comentada

## Para onde vai a carga

A maior parte da carga são as conexões abertas, não os carregamentos de página. 5.000.000 de torcedores recebem cada um uma atualização a cada 50 segundos em média: 5.000.000 ÷ 50 = 100.000 mensagens por segundo. Cada conexão aberta também ocupa cerca de 20 KB de memória no seu gateway, então 5.000.000 de torcedores precisam de cerca de 100 GB no total. Em uma instância de gateway com 32 GB caberiam 1,6 milhão de conexões pela memória, mas o limite próprio dela é 1.000.000.

Os testes ocultos pressionam os dois lados. Um gol no fim multiplica as atualizações por dez durante 10 segundos: 1.000.000 de mensagens por segundo, junto com dez vezes os carregamentos de página. Um gateway morto derruba de uma vez todos os torcedores que mantinha, e todos esses torcedores querem se reconectar. O resto dos gateways precisa de espaço para eles, e precisa aceitá-los num ritmo que dê conta.

As páginas das partidas são a parte fácil: 2.000 rps sobre 2.000 partidas, com algumas partidas grandes recebendo a maior parte das visualizações, então um cache de vida curta absorve a maioria das leituras.

## O design de referência

O Client, com Jitter de reconexão em 20 s, se conecta por meio de um AWS ALB a 4 cards WebSocket Gateway Socket.IO. Cada card roda 2 instâncias com Máximo de conexões 1.000.000, Memória 32 GB, Mensagens por segundo 200.000 e Novas conexões por segundo 20.000. Isso dá 8.000.000 de slots de conexão para 5.000.000 de torcedores (60% cheios) e 1.600.000 mensagens por segundo. As páginas das partidas vão para 4 App Servers Go, um Cache Redis com TTL de 2 s e o PostgreSQL. Isso custa US$ 1.131 por mês: PostgreSQL US$ 260, os App Servers US$ 280, US$ 140 por card de gateway, o ALB US$ 25 e o Redis US$ 6.

"Um dia de jogos movimentado" passa sem erros, e todo torcedor continua conectado.

"Um gol no último minuto" manda dez vezes as mensagens por torcedor (1.000.000 por segundo) e dez vezes os carregamentos de página, a partir dos 20 segundos, por 10 segundos. Ele passa sem erros: as mensagens ficam abaixo dos 1.600.000 por segundo que os gateways conseguem enviar, e os App Servers vão de cerca de 7% ocupados para cerca de 70%.

"Um gateway cai no intervalo" derruba o primeiro card de gateway de vez aos 20 segundos, em uma execução de 120 segundos, e baixa a meta de conectados para 70%. Ele passa sem erros. Os 1.250.000 torcedores daquele card voltam ao longo de cerca de 20 segundos para as 6 instâncias restantes, que têm espaço para 6.000.000 e conseguem aceitar 120.000 conexões novas por segundo. A parcela de conectados cai para cerca de 75% na queda e se recupera.

O jitter é o que faz isso funcionar. Sem ele, a mesma referência falha no teste: cerca de 98% das tentativas de conexão são recusadas por mais de 30 segundos. A folga sozinha não ajuda quando 1.250.000 clientes se reconectam nos mesmos 100 ms. Com uma espera aleatória de 0 a 20 segundos, eles chegam a cerca de 62.000 por segundo, abaixo dos 120.000 dos sobreviventes.

Não há desafio de custo aqui: nada mais barato passou em todos os testes. Os gateways são baratos; o banco de dados é a maior linha.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum não tem jitter no Client e tem 3 cards de gateway Socket.IO de 2 instâncias, com as mesmas configurações exceto Mensagens por segundo 100.000, e 2 App Servers Go. São 6.000.000 de slots para 5.000.000 de torcedores (20% de folga) e 600.000 mensagens por segundo. Custa US$ 851 por mês e passa em "Um dia de jogos movimentado".

"Um gol no último minuto" falha com 10,7% de erros e um p95 de 6,2 s. Uma rajada de 1.000.000 de mensagens por segundo encontra 600.000 por segundo de capacidade, e a fila acumulada que ela forma leva cerca de 10 segundos para se esvaziar depois que a rajada termina.

"Um gateway cai no intervalo" falha feio: 99,7% das tentativas de conexão são recusadas. 2.000.000 de torcedores perdem o seu gateway de uma vez e todos tentam de novo no mesmo instante, a cada segundo, então os sobreviventes recusam quase todos. E mesmo com um ritmo perfeito, os 4.000.000 de slots restantes não comportam 5.000.000 de torcedores, então 1.000.000 nunca voltaria.

A lição é esta: dimensione os gateways de conexão para N−1, para que perder um ainda comporte todo mundo; mantenha folga de mensagens para rajadas; e faça os clientes se reconectarem com jitter (e backoff), para que uma falha vire um fluxo constante de reconexões em vez de uma tempestade.

## O que o simulador deixa de fora

Não há salas por partida: todo torcedor recebe atualizações na taxa média da plataforma, não só da partida que acompanha. Sessões fixas e estado de conexão não são modelados, nem redes móveis derrubando conexões por conta própria. O custo de CPU dos handshakes TLS, os limites de conexão do próprio ALB e a largura de banda também não são simulados.

## Coisas para experimentar

- Defina o Jitter de reconexão do Client como 0 na referência e execute "Um gateway cai no intervalo". Quanto tempo duram as tentativas recusadas?
- Baixe as Mensagens por segundo de cada card de gateway para 100.000 na referência e execute "Um gol no último minuto". A fila acumulada volta?
- Remova o quarto card de gateway da referência, mantenha o jitter e execute o teste do gateway. O jitter basta quando os sobreviventes não têm espaço?
