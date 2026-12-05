# Solução comentada

## Para onde vão os slots

1.000 verificações ficam devidas a cada segundo. Cada uma segura um slot de Worker durante os 5 ms de preparação, a chamada ao site e a escrita do resultado. Os sites respondem em cerca de 150 ms na mediana, mas a cauda lenta puxa a média para um pouco mais de 200 ms, então em um minuto normal cerca de 230 slots estão ocupados a cada momento.

A hospedagem compartilhada carrega 5% das verificações: 50 por segundo. Quando ela recusa conexões, cada uma dessas chamadas falha depois de cerca de um segundo, o que soma cerca de 50 slots ocupados. Isso é inofensivo. Quando ela para de responder, cada chamada espera 20 segundos a mais. Se os Workers esperarem até o fim, só a hospedagem compartilhada precisa de cerca de 1.000 slots, quatro vezes toda a carga normal, e as verificações de todos os outros sites ficam na fila atrás delas.

Então o número que importa não é quantas verificações falham, mas por quanto tempo uma verificação que está falhando pode segurar seu slot.

## O design de referência

Um Scheduler cron, o relógio das verificações, publica cada verificação devida em uma Queue RabbitMQ. Os dois ficam com os padrões. Um único card Celery Worker, Checkers, a consome:
- 8 instâncias com concorrência de 64, aumentada de 8 porque uma verificação passa quase todo o tempo esperando o site: 512 slots;
- um tempo de serviço de 5 ms, abaixo dos 100 ms padrão, porque preparar uma requisição é rápido;
- um timeout da chamada de 2.000 ms, a regra do enunciado: depois de 2 segundos o site conta como fora do ar, então o Worker para de esperar, libera o slot e registra "fora do ar".

Os resultados vão para um Time-Series Database InfluxDB com os padrões. O design custa cerca de US$ 834 por mês: US$ 560 pelos Checkers, US$ 184 pelo InfluxDB, US$ 70 pelo RabbitMQ e US$ 20 pelo cron.

Em "Um minuto normal" o tempo p95 de verificação é de cerca de 658 ms, quase tudo a própria cauda lenta dos sites, e os Checkers ficam cerca de 45% ocupados. 2.000 ms fica muito acima do p99 de 1.200 ms dos sites, então o timeout quase não corta nenhuma verificação saudável.

"A hospedagem compartilhada recusa conexões" dá um p95 de cerca de 868 ms: as chamadas recusadas falham rápido e são registradas como fora do ar. "A hospedagem compartilhada para de responder" soma 20 segundos a cada chamada à hospedagem compartilhada a partir dos 20 s, por 30 segundos. Cada uma dessas chamadas agora termina no timeout de 2 segundos. O p95 é de novo de cerca de 868 ms, os Checkers ficam cerca de 54% ocupados, e nada se perde.

Para o desafio de custo, um design de prova fica em US$ 604, 72% da referência: o mesmo timeout com 5 instâncias de Checker e um schedule Temporal em vez do cron. A referência mantém 8 instâncias para deixar folga para um minuto mais movimentado que o pico declarado.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem o mesmo relógio, a mesma fila e o mesmo banco de dados, com Checkers dimensionados para o minuto normal e sem timeout da chamada: 6 instâncias com concorrência de 64, 384 slots. Custa cerca de US$ 694, e em "Um minuto normal" fica cerca de 60% ocupada, com o mesmo p95 de cerca de 658 ms. Ela também passa em "A hospedagem compartilhada recusa conexões", então os testes visíveis parecem bem.

"A hospedagem compartilhada para de responder" a quebra. Toda verificação da hospedagem compartilhada agora segura seu slot por mais de 20 segundos, os 384 slots enchem, e as verificações de todos os outros clientes esperam na fila atrás delas. Os Checkers ficam cerca de 86% ocupados ao longo da execução, e o tempo p95 de verificação é de cerca de 23.695 ms, quase cinco vezes o limite. Nada se perde: a fila guardou todas as verificações. Elas estão atrasadas, e verificações atrasadas significam alertas atrasados para sites que nunca estiveram fora do ar.

Comprar mais Workers não é a resposta. Sem timeout, o design só passa no travamento com cerca de 17 instâncias, e isso custa cerca de US$ 1.464, acima do orçamento. As mesmas 6 instâncias com um timeout da chamada de 2.000 ms passam em todos os testes, com um p95 de cerca de 868 ms durante o travamento e os Checkers cerca de 72% ocupados.

A questão: um servidor morto que recusa você custa um segundo; um servidor morto que nunca responde custa o quanto você estiver disposto a esperar. Decida quanto vale uma resposta, e pare de esperar ali.

## O que o simulador deixa de fora

O simulador trata todos os sites dos clientes como dois provedores, então "a hospedagem compartilhada para de responder" trava todos os sites dela de uma vez. Verificadores reais também tentam de novo uma verificação que falhou a partir de um segundo local antes de alertar, para que um soluço de rede não acorde um cliente, e espalham as verificações pelo minuto por site em vez de em um único tique do relógio. Uma verificação que dá timeout aparece aqui como verificação concluída (o resultado "fora do ar" é guardado), que é o que um serviço de disponibilidade faz. As chamadas aos sites não têm preço.

## Coisas para testar

- Remova o timeout da chamada da referência e rode "A hospedagem compartilhada para de responder". Observe a fila e o p95.
- Defina o timeout da chamada como 10.000 ms e rode o teste oculto de novo. As verificações da hospedagem compartilhada agora terminam em 10 segundos, os Checkers ficam cerca de 79% ocupados, e o p95 é de cerca de 8.133 ms: um timeout só protege você se for curto.
- Remova o timeout e aumente as instâncias até o teste oculto passar. Compare o custo com o orçamento.
