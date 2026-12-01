## 1

El CRM acepta 10 llamadas por segundo tuyas, haga lo que haga tu diseño. En un día normal envías 4. Durante un recálculo el Planificador publica 16 por segundo durante medio minuto. ¿Adónde van las otras 6 por segundo si el conector envía todo lo que recibe?

## 2

No puedes hacer más rápido el CRM, pero decides cuántas llamadas hay en curso. Cada hueco del conector hace una llamada a la vez y retiene el lote unos 0,75 s, así que un hueco envía unas 1,3 llamadas por segundo. Elige un número de huecos que se quede por debajo de 10 llamadas por segundo incluso con la Cola llena, y deja que la Cola guarde el resto del recálculo. Luego mira el otro lado: con demasiado pocos huecos, el atasco tarda más de un minuto en vaciarse.

## 3

Un Planificador Airflow publica en una Cola Amazon SQS, conectada con Publish a una Cola de mensajes fallidos. Un Conector de datos Kafka Connect con 1 instancia y una Concurrencia por instancia de 6 la consume, lee un Almacén de datos Snowflake con una arista Query y llama al CRM. Seis huecos envían como mucho unas 8 llamadas por segundo.
