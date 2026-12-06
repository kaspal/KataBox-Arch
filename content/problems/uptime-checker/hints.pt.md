## 1

Um Worker mantém seu slot até o site responder. Por quanto tempo uma verificação segura um slot quando o site recusa a conexão, e por quanto tempo quando o site a aceita e depois não diz nada?

## 2

O enunciado já diz por quanto tempo vale a pena esperar uma verificação: depois de 2 segundos o site conta como fora do ar. Um Worker que continua esperando depois desse ponto não aprende nada, e o slot dele faz falta para a próxima verificação na fila. Desista da chamada, e deixe a verificação registrar "fora do ar".

## 3

Um Scheduler cron publica em uma Queue RabbitMQ. Um único card Celery Worker a consome: 8 instâncias, concorrência de 64, tempo de serviço de 5 ms e timeout da chamada de 2.000 ms. Ele grava os resultados em um Time-Series Database InfluxDB.
