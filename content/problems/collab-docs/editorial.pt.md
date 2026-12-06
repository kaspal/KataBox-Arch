# Solução comentada

## Para onde vai a carga

A 6.000 mensagens/s, cerca de 5.400 são edições e cerca de 600 são snapshots. Os snapshots são fáceis: menos de 10 MB/s no PostgreSQL.

As edições dão forma ao design. O servidor de sincronização ao qual uma edição chega a publica, e todo servidor de sincronização que assina o barramento a recebe. Então cada card de sincronização trabalha em toda edição do sistema, não só nas edições dos seus próprios editores.

A conta não acompanha as edições. 5.400 edições por segundo durante um mês são cerca de 14.200 milhões de mensagens, mas o Redis Pub/Sub é auto-hospedado: um nó a US$ 36 por mês, sem taxa por mensagem. A maior parte da conta são os servidores de sincronização e o PostgreSQL.

## O design de referência

Um Network Load Balancer, que transporta WebSockets, distribui os editores por dois cards de sincronização, Sync A e Sync B, cada um com 3 instâncias Go. Os dois publicam edições em um Redis Pub/Sub, o "barramento de edições", e os dois consomem dele, então uma edição digitada no Sync A chega aos editores no Sync B. Os snapshots vão para um PostgreSQL primário, com um segundo PostgreSQL em uma ligação Replicar como cópia de reserva.

Ele custa cerca de US$ 1.001 por mês, US$ 36 disso para o barramento. Em um dia de trabalho normal cada card de sincronização fica cerca de 28% ocupado e o p95 fica perto de 29 ms.

"500 editores em um só documento" triplica as edições e deixa alguns documentos muito mais populares que o resto (Zipf 2,0). Isso não cria nenhum servidor quente, porque o barramento entrega toda edição a todo servidor de sincronização, seja qual for o documento. Edições triplicadas quase triplicam o trabalho de cada card, e os dois ainda têm folga: o p95 fica perto de 29 ms. A taxa mensal mostrada durante esse teste fica em cerca de US$ 1.001, porque o barramento não cobra por mensagem.

"Um servidor de sincronização cai" derruba o Sync A aos 20 segundos e permite 3% de erros, 97% de disponibilidade e um p95 de 2 segundos. O load balancer precisa de dois health checks com falha, com 2 segundos de intervalo, então por 2 a 4 segundos ele continua mandando editores ao card morto. Cerca de 1,7% das mensagens falham e o p95 sobe para cerca de 1 segundo. Depois o Sync B carrega tudo: cada card é dimensionado para fazer isso sozinho.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem o mesmo load balancer, barramento e PostgreSQL, sem a réplica, e um único card de sincronização de 3 instâncias. Ela custa cerca de US$ 531 por mês e passa no dia de trabalho normal, com o card cerca de 38% ocupado e um p95 perto de 27 ms.

Em "500 editores em um só documento" esse card trata toda edição publicada e toda edição entregue a três vezes a taxa. Os slots dele enchem, as edições ficam na fila, e cerca de 3,9% das mensagens falham. Em "Um servidor de sincronização cai" não há um segundo card para receber os editores: dos 20 segundos em diante, nada responde, e cerca de 67% das mensagens falham.

## O que o simulador deixa de fora

Editores reais mesclam edições simultâneas no mesmo ponto com transformações operacionais ou CRDTs, aplicam as edições de um documento na mesma ordem em todo lugar, e mostram quem está presente e onde estão os cursores. Nada disso é simulado. Este problema mede a entrega, o custo do fan-out e o failover. Em escala maior você também encaminharia cada documento a alguns servidores de sincronização escolhidos em vez de mandar toda edição a todos eles.

## Coisas para testar

- Adicione um terceiro card de sincronização e rode o dia de trabalho normal. Cada card ainda recebe toda edição: quanto menos ocupado cada um fica?
- Reduza cada card de sincronização para 2 instâncias e rode "Um servidor de sincronização cai".
- Junte o Sync A e o Sync B em um card de 6 instâncias. Compare o custo, depois pense no que acontece quando esse card para.
