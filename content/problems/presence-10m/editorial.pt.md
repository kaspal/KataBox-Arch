# Solução comentada

## Para onde vai a carga

Quase nada dela são mensagens. 10.000.000 usuários recebem cada um uma mudança de status a cada 200 segundos, mais ou menos: 10.000.000 ÷ 200 = 50.000 mensagens por segundo, que uma única instância Phoenix (50.000 por segundo) conseguiria enviar sozinha. As requisições também são leves: 4.500 leituras de lista de amigos e 500 mudanças de status por segundo.

A carga são as próprias conexões. Cada uma ocupa cerca de 20 KB da memória de um gateway, ociosa ou não: 10.000.000 × 20 KB dá cerca de 200 GB. Uma instância Phoenix permite 1.000.000 conexões, mas com os 8 GB de memória padrão ela comporta só 8 GB ÷ 20 KB = 400.000. Presença nesse tamanho é um problema de memória.

O teste oculto é sobre o momento em que essas conexões se movem. Um gateway reinicia durante um deploy: todos os usuários nele caem de uma vez e querem voltar. Os outros gateways precisam de espaço para eles, e precisam deixá-los entrar em um ritmo que consigam aguentar: cada instância aceita 2.000 conexões novas por segundo.

## O design de referência

O Client (um app móvel) se conecta por um AWS ALB a 5 cartões de WebSocket Gateway Phoenix de 3 instâncias cada, com a Memória aumentada para 32 GB, para que cada instância comporte suas 1.000.000 conexões completas. São 15.000.000 slots para 10.000.000 usuários, 67% cheios. O Jitter de reconexão do Client está em 120 s. As requisições vão para 2 App Servers em Go, que leem e gravam o status em um armazenamento Redis e publicam as mudanças em um tópico NATS; 3 instâncias de notificador Celery com concorrência de 32 o consomem. Isso custa cerca de US$ 1.519 por mês: US$ 1.050 das 15 instâncias de gateway, US$ 210 dos notificadores, US$ 140 dos App Servers, US$ 70 do NATS, US$ 25 do ALB e US$ 24 do Redis.

Por que esses números:

- **Memória 32 GB.** 32 GB ÷ 20 KB dá 1.600.000, então vale o limite próprio da instância, de 1.000.000. Com os 8 GB padrão, as mesmas 15 instâncias comportam 6.000.000: a referência falha em "Uma noite normal" com 95,3% das suas tentativas de conexão recusadas.
- **5 cartões de 3.** O teste derruba um cartão inteiro, então dimensione para perder um: os 4 cartões restantes comportam 12.000.000. Com 4 cartões de 3 (US$ 1.309), só 9.000.000 cabem depois do reinício, e 17,3% das requisições falham.
- **Jitter de reconexão 120 s.** Um cartão morto derruba 2.000.000 usuários. As 12 instâncias restantes aceitam 12 × 2.000 = 24.000 por segundo. Espalhados por 120 s, os usuários voltam a cerca de 16.700 por segundo, cerca de 70% disso, então nenhum é recusado.
- **Notificadores 3 × 32.** Uma mudança de status prende um slot de notificador por cerca de 0,12 s; 500 por segundo precisam de cerca de 60 slots, e 96 os mantêm cerca de 62% ocupados.

"Uma noite normal" passa com um p95 de cerca de 7,6 ms e sem erros, com todos os usuários conectados.

"Um gateway reinicia durante um deploy" derruba o primeiro cartão de gateway aos 20 s e o traz de volta aos 50 s, em uma execução de 180 segundos, e baixa a meta de conectados para 70%. A fatia de conectados cai para 80% no momento da queda e volta a subir conforme os 2.000.000 usuários retornam nos dois minutos seguintes. Nenhuma tentativa é recusada: sem erros, e um p95 de cerca de 7,9 ms.

Para o desafio de custo, um design de prova sai por US$ 1.110, 73% do custo da referência, abaixo da meta de 75%. Ele mantém os gateways de 32 GB e o jitter de 120 s, mas roda 13 instâncias de gateway (dois cartões de 2, três de 3), um App Server, uma instância de notificador com concorrência de 32, um tópico Redis Pub/Sub, um armazenamento Redis menor e um AWS Global Accelerator na frente. Com 13 instâncias ele tem menos folga: perder um cartão de 3 deixa 10.000.000 slots para 10.000.000 usuários.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem a mesma plataforma, com as mesmas 15 instâncias de gateway, a mesma memória e o mesmo back end, mas deixa o Jitter de reconexão do Client em 0. Ela custa os mesmos US$ 1.519 e passa em "Uma noite normal".

Quando o primeiro cartão morre, seus 2.000.000 usuários tentam todos reconectar nos mesmos 100 ms. Os sobreviventes aceitam 24.000 por segundo, cerca de 2.400 naquele momento, e recusam o resto. Os usuários recusados esperam o backoff de 1 s do Client e tentam de novo, todos juntos outra vez, e são recusados outra vez. 99,5% das requisições do teste são erros: quase todos são essas reconexões repetidas e recusadas. Os gateways tinham o espaço; o que faltava era o tempo.

O jitter só ajuda se a janela for larga o bastante. Com 30 s, os usuários voltam a cerca de 67.000 por segundo, quase três vezes o que os sobreviventes aceitam: 50,6% de erros. Com 60 s, cerca de 33.000 por segundo: 19,7% de erros. Com 90 s (cerca de 22.000 por segundo, logo abaixo de 24.000) o teste passa, com pouca margem.

A questão é esta: dez milhões de conexões ociosas se dimensionam pela memória, com a folga de um cartão a mais, e a janela de reconexão precisa satisfazer usuários derrubados ÷ janela ≤ taxa de aceitação dos sobreviventes. A janela mais larga não custa nada além de tempo: os usuários do cartão reiniciado esperam até dois minutos pelas suas bolinhas.

## O que o simulador deixa de fora

Clientes reais também fazem backoff exponencial quando recusados; aqui eles tentam de novo depois de um backoff fixo, espalhados pelo jitter. Um deploy real reinicia os gateways um por um e pode drenar as conexões aos poucos antes de parar; aqui um cartão morre de uma vez. Cada usuário recebe mudanças de status na taxa média da plataforma: quem é amigo de quem, e a distribuição de uma mudança para muitos amigos, não são modelados. Os limites de conexão do próprio ALB, o custo do handshake TLS, as redes móveis derrubando conexões e os heartbeats que mantêm vivas as conexões ociosas também não são simulados.

## Coisas para testar

- Defina o Jitter de reconexão do Client em 60 s na referência e execute o teste do gateway. Quantos erros?
- Mantenha o jitter em 120 s, mas aumente Novas conexões por segundo em cada gateway. Quão estreita a janela pode ficar?
- Volte a Memória dos gateways para 8 GB e execute "Uma noite normal". De quantas instâncias você precisaria em vez disso?
