## 1

Some o que um resumo custa a um executor: a montagem, o overhead de início e, se a tarefa envia o e-mail sozinha, a espera pelo provedor. Multiplique por 30.000 e divida pelos seus executores. Agora pergunte quais dessas três partes você controla, e qual o provedor controla.

## 2

Um executor esperando o provedor de e-mail não está fazendo nada, e ele é o slot mais caro do design. Se o provedor ficar mais lento, toda tarefa fica mais lenta junto, e o job inteiro escorrega em direção às 7:00. Deixe o job Batch só montar: ele publica cada resumo pronto em uma fila, e slots de Worker baratos fazem a espera. Mantenha esses Workers bem abaixo das 200 chamadas por segundo do provedor.

## 3

Ligue um Scheduler cron a um card Batch Apache Spark on Amazon EMR com 12 instâncias (48 executores), que lê um banco de dados PostgreSQL e publica cada resumo em uma fila RabbitMQ. 3 Celery Workers com concorrência 16 e um Tempo de serviço de 10 ms pegam os resumos da fila e chamam o provedor de e-mail.
