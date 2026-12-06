# Solução comentada

## Para onde vai a carga

A 800 URLs/s, quase todo o tempo vai para um passo: a busca. Ela leva cerca de 250 ms na mediana, e um Worker mantém a sua thread durante toda a espera. Só isso já significa cerca de 200 threads ocupadas a qualquer momento, mais quando a cauda lenta aparece. A web permite 1.000 buscas/s, então há pouca folga. Com Zipf 0,9 sobre 2 milhões de URLs, uma boa parte do que a fronteira envia são repetições. Cada repetição que você busca ocupa uma thread e gasta limite de taxa em uma página que você já armazenou. Uma consulta de um milissegundo pode substituir uma busca de 250.

## O design de referência

Um Scheduler (Airflow) publica URLs em uma Queue SQS. 6 Crawler Workers com 64 threads cada as pegam da Queue. Antes de buscar, cada Worker consulta um Cache Redis de URLs já vistas (4 GB, TTL de um dia). Um acerto significa "já vista, pule", e o trabalho termina ali. Uma falha de cache registra a URL, busca a página e a grava no Cassandra com 8 partições.

Isso custa cerca de US$ 5.026 por mês. O seu p95 é de cerca de 0,4 s em um rastreamento normal. Com duplicatas, a maioria das URLs é pulada e o p95 cai para cerca de 0,06 s. Com servidores lentos, chega a cerca de 1,7 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem o Cache de URLs já vistas. Passa em "Rastreamento normal" com um p95 perto de 1,3 s. Busca tudo, mas há threads suficientes para dar conta.

"Um site cheio de links duplicados" dobra a taxa de URLs e torna as repetições muito mais comuns (Zipf 1,6). Sem a verificação, os Workers buscam cada repetição. As suas threads enchem, a Queue cresce, e o p95 chega a cerca de 38 s. "Servidores lentos" soma 1,5 s a cada busca por 30 s, e permite um p95 de até 8 s. Cada busca agora ocupa uma thread várias vezes mais tempo, a fila acumulada cresce, e o p95 chega a cerca de 23 s. A referência sobrevive aos dois porque busca muito menos páginas, então as suas threads continuam livres.

## Coisas para testar

- Remova o Cache da referência e compare quantas buscas chegam à web no rastreamento normal.
- Reduza o TTL para um minuto e observe a taxa de acerto cair.
- Remova Workers um de cada vez e encontre o menor número que ainda mantém o p95 abaixo do limite quando as buscas ficam lentas.
