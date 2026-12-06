## 1

Quantos eventos estão sendo aplicados no mesmo momento no dia de pagamento? Cada um segura uma partição até a escrita no livro-razão terminar. Compare esse número com o número de partições do Stream, e depois com o número de slots de consumidor que você desenhou. Qual dos dois limita você?

## 2

Consumidores além do número de partições ficam parados, então aumente as partições primeiro, depois dê aos consumidores slots suficientes para preenchê-las. Depois pense na queda: quando os consumidores voltam, os eventos que eles estavam segurando ainda mantêm suas partições até o timeout de sessão acabar. No pico do dia de pagamento isso é uma grande parte da largura do log, perdida por 45 segundos por padrão.

## 3

Um Stream Kafka com 96 partições e um timeout de sessão de 10 s. Quatro cards Worker Celery como consumidores de ledger, cada um com 3 instâncias (8 slots cada) e um tempo de serviço de 10 ms, todos gravando em um livro-razão PostgreSQL. Uma Producer API Go na frente do Stream.
