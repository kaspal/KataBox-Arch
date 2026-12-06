# Solução comentada

## Para onde vai a carga

Com 2.000 eventos/s, cerca de 1.400 vão para os endpoints dos clientes em geral e cerca de 600 vão para a Acme. O trabalho é esperar: um Sender segura um slot por chamada. Só pelas medianas, 1.400 × 0,2 s + 600 × 0,1 s mantêm cerca de 340 slots ocupados, e a cauda lenta dos endpoints em geral acrescenta muitos mais.

Os testes ocultos mudam as contas. Quando a Acme cai, os seus 600 eventos por segundo seguram cada um um slot pelo timeout de conexão de 1 s só para falhar, e cada nova tentativa segura um de novo. Quando os endpoints em geral ficam 1 s mais lentos, as suas 1.400 chamadas por segundo levam cerca de 1,2 s cada: cerca de 1.700 slots só para elas, antes da Acme e da cauda.

## O design de referência

A Events API roda em 2 instâncias Go e publica em uma Queue SQS com max_retries em 8. Uma Dead-letter Queue está ligada a partir dessa fila. 28 Senders Celery, cada um com concorrência de 64, consomem dela: 1.792 slots no total. Muitos slots por instância é o certo aqui, porque enviar é esperar pela rede, não usar a CPU. Isso custa cerca de US$ 8.410 por mês, com um p95 perto de 1 s em um dia normal.

"O endpoint da Acme cai por um minuto" derruba a Acme aos 20 segundos por 60 segundos, em uma execução de 150 segundos. Ele admite um p95 de 120 segundos e nenhuma mensagem perdida. Chamadas que falharam e têm nova tentativa não são erros (o evento ainda está a caminho); os Resultados as contam separadamente como tentativas repetidas. As novas tentativas esperam 1, 2, 4, 8, 16, 32, 32 e 32 segundos, cerca de dois minutos no total, o que dura mais que a queda, então cada evento chega à Acme quando ela volta, com um p95 de cerca de 41 segundos. Tudo o que ainda falhasse iria para a Dead-letter Queue. "Os endpoints dos clientes ficam lentos" acrescenta 1 s a cada chamada aos endpoints em geral a partir dos 15 segundos, por 30 segundos, com um limite de p95 de 10 segundos. Os 1.792 slots dão conta com um p95 de cerca de 5,9 segundos.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma fila com o padrão de 3 novas tentativas e sem Dead-letter Queue, e 22 Senders de 64: 1.408 slots, por cerca de US$ 7.990 por mês. Ela passa em "Um dia normal" com o mesmo p95 perto de 1 s.

Durante a queda da Acme, cada evento falha depois de 1 s e tem nova tentativa depois de 1, 2 e 4 segundos. Essas esperas somam só 7 segundos, então as novas tentativas se esgotam enquanto a Acme ainda está fora do ar, e cerca de 5.198 mensagens são perdidas. Quando os endpoints ficam lentos, os 1.408 slots são menos do que as chamadas lentas precisam, uma fila acumulada se forma na fila, e o p95 chega a cerca de 10,7 segundos, acima do limite.

## O que o simulador deixa de fora

O próximo passo de costume é o isolamento por cliente: uma fila e um pool de senders separados para cada cliente grande, para que a queda de um cliente não tome os slots de todo mundo. O simulador não roteia as chamadas para um provedor específico por um pool específico, porque provedores externos não são cartões, então ele não consegue mostrar o isolamento; em vez disso, este problema mede as novas tentativas, as mensagens mortas e a capacidade dos senders. Assinaturas, chaves de idempotência e ordenação por cliente também não são simuladas.

## Coisas para experimentar

- Mantenha 8 novas tentativas, mas remova a Dead-letter Queue. Depois tente 5 novas tentativas (31 segundos de espera) com ela, e veja para onde vão os eventos que falharam.
- Reduza os Senders de volta para 22 instâncias e rode "Os endpoints dos clientes ficam lentos" de novo. Depois tente uma concorrência de 8, o padrão do Celery, e conte as instâncias de que você precisaria.
