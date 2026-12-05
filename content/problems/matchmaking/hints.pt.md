## 1

Uma fila deixa os jogadores esperarem em vez de falharem, mas só ajuda se os matchers conseguirem alcançá-la. Quão ocupados estão seus matchers no pico, e o que acontece com a fila quando chega o dobro de jogadores?

## 2

Os jogadores querem uma partida perto deles, então o matchmaking se divide naturalmente por região. Uma pilha completa em cada região, com sua própria fila e seus próprios matchers, reduz pela metade a carga que cada uma vê, e se uma região se perde, o DNS pode mandar seus jogadores para a outra.

## 3

Coloque um DNS Route 53 (TTL 30 s) na frente de duas regiões, us-east e eu-west. Em cada uma, ligue um AWS ALB a App Servers Go com 2 instâncias, uma fila RabbitMQ, matchers Celery com 4 instâncias, concorrência de 64 e tempo de serviço de 200 ms, e uma tabela DynamoDB. Cada região faz o matchmaking dos seus próprios jogadores.
