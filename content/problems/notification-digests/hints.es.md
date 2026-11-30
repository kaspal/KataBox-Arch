## 1

Suma lo que le cuesta un resumen a un ejecutor: la construcción, la sobrecarga de arranque y, si la tarea envía el correo ella misma, la espera al proveedor. Multiplica por 30 000 y divide entre tus ejecutores. Ahora pregúntate cuál de esas tres partes controlas tú, y cuál controla el proveedor.

## 2

Un ejecutor que espera al proveedor de correo no está haciendo nada, y es el hueco más caro del diseño. Si el proveedor va más lento, cada tarea va más lenta con él, y todo el trabajo se desliza hacia las 7:00. Deja que el trabajo Batch solo construya: publica cada resumen terminado en una cola, y huecos baratos de Worker hacen la espera. Mantén esos Workers muy por debajo de las 200 llamadas por segundo del proveedor.

## 3

Conecta un Scheduler cron a una tarjeta Batch Apache Spark on Amazon EMR con 12 instancias (48 ejecutores), que lee de una base de datos PostgreSQL y publica cada resumen en una cola RabbitMQ. 3 Workers Celery con concurrencia 16 y un tiempo de servicio de 10 ms sacan los resúmenes de la cola y llaman al proveedor de correo.
