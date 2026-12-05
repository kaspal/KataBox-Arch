# Solução comentada

## Para onde vai a carga

Com 20.000 requisições/s, cerca de 18.000 são carregamentos de página que leem uma sessão e cerca de 2.000 são logins que escrevem uma. 2 milhões de sessões de cerca de 2 KB são mais ou menos 4 GB, então um Redis de 8 GB guarda todas com folga. O Redis responde em uma fração de milissegundo, então o tempo vai para os App Servers: 20.000 requisições × 10 ms ≈ 200 vagas ocupadas ao mesmo tempo.

Velocidade é fácil. A parte difícil é que toda requisição depende do armazenamento de sessões.

## O design de referência

Um Load Balancer (AWS ALB, round robin) distribui as requisições entre dois cartões App Server Node.js, Web A e Web B, com 5 instâncias cada na concorrência padrão de 64: 640 vagas, 320 por cartão. Os dois leem e escrevem sessões em um Cache Redis de 8 GB com TTL de 86.400 s, então uma sessão dura um dia. Um segundo Redis do mesmo tamanho está conectado a ele com uma conexão Replicar. Isso custa cerca de US$ 920 por mês, com p95 perto de 31 ms.

"Um app server morre" derruba Web A aos 20 segundos, para sempre. Ele permite 3% de erros, 97% de disponibilidade e um p95 de 100 ms. O Load Balancer continua mandando metade das requisições para o cartão morto até os health checks perceberem, 2 a 4 segundos depois, e essas requisições falham: cerca de 1,7% da execução. Depois disso, as 320 vagas de Web B carregam a carga inteira.

"O primário do armazenamento de sessões falha" derruba o primário do Redis aos 20 segundos, para sempre, em uma execução de 120 segundos, e permite 5% de erros. As leituras já se espalham pelas duas cópias, então, assim que os health checks desviam os carregamentos de página do primário morto, a réplica os responde. Os logins falham até a réplica ser promovida, depois do tempo de failover padrão do Redis, de 5 segundos. Cerca de 1,2% das requisições falham no total.

## Por que a primeira tentativa falha

Uma primeira tentativa comum usa os mesmos dois cartões App Server, mas o Load Balancer roteia por hash da chave, então cada usuário fica preso a um cartão, e há um único Redis sem réplica. Custa cerca de US$ 823 por mês e passa em "Um dia normal".

Ela também passa em "Um app server morre", com cerca de 1,7% de erros, o mesmo que a referência: o roteamento fixo não ajuda nem atrapalha aqui, porque as sessões ficam no Redis de qualquer jeito. O teste de failover é onde ela quebra. Sem réplica não há nada para promover, então dos 20 segundos até o fim da execução toda requisição falha. São 100 de 120 segundos: cerca de 83% de erros.

A lição: tirar as sessões dos App Servers só muda o ponto único de falha de lugar, a menos que o próprio armazenamento tenha uma cópia que possa assumir.

## O que o simulador deixa de fora

A primeira tentativa clássica guarda as sessões na memória de cada App Server e usa roteamento fixo para que um usuário continue caindo no servidor que guarda a dele. Quando esse servidor morre, os usuários dele são deslogados. O simulador não modela estado dentro dos App Servers, então não consegue mostrar essa falha. Este problema testa a parte que ele consegue medir: o armazenamento de sessões e o failover dele.

## Coisas para testar

- Apague a réplica e execute "O primário do armazenamento de sessões falha". Depois coloque-a de volta e reduza o tempo de failover.
- Junte os dois cartões App Server em um de 10 instâncias e execute "Um app server morre".
- Mude o Load Balancer da referência para hash da chave e execute os dois testes ocultos. Os números quase não se mexem.
