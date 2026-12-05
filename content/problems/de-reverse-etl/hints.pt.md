## 1

O CRM aceita 10 chamadas por segundo de você, faça seu design o que fizer. Em um dia normal você envia 4. Durante um recálculo o Scheduler publica 16 por segundo por meio minuto. Para onde vão as outras 6 por segundo se o conector envia tudo o que recebe?

## 2

Você não pode deixar o CRM mais rápido, mas decide quantas chamadas estão em andamento. Cada slot do conector faz uma chamada de cada vez e mantém o lote por cerca de 0,75 s, então um slot envia cerca de 1,3 chamada por segundo. Escolha um número de slots que fique abaixo de 10 chamadas por segundo mesmo quando a Queue está cheia, e deixe a Queue guardar o resto do recálculo. Depois confira o outro lado: com slots de menos, a fila acumulada leva mais de um minuto para esvaziar.

## 3

Um Scheduler Airflow publica em uma Queue Amazon SQS, ligada com uma conexão Publicar a uma Dead-Letter Queue. Um Data Connector Kafka Connect com 1 instância e Concorrência por instância 6 a consome, lê um Data Warehouse Snowflake com uma conexão Consulta e chama o CRM. Seis slots enviam no máximo cerca de 8 chamadas por segundo.
