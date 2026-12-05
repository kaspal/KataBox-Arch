## 1

Um painel de 30 dias lido dos pontos brutos leva cerca de 1,4 s e ocupa um dos 64 slots do banco de dados o tempo todo. Quantos slots 11 deles por segundo mantêm ocupados? E o que acontece com as escritas dos agentes, que precisam dos mesmos slots, quando chegam seis vezes mais?

## 2

Um gráfico de 30 dias precisa de um valor por minuto, não de um a cada 10 segundos. Some os pontos à medida que chegam, uma linha por série por minuto, e deixe os painéis lerem essas linhas no lugar. Um stream na frente do banco de séries temporais permite que um processador grave as duas coisas: os pontos brutos e os agregados.

## 3

Ligue o App Server para publicar os lotes no Apache Kafka com 16 partições. O Apache Flink com 4 instâncias (16 slots) o consome e grava tanto no Grafana Mimir (pontos brutos) quanto no PostgreSQL (agregados por minuto). Ligue o App Server para ler os painéis só do PostgreSQL.
