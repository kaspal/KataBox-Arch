## 1

Un Worker mantiene su hueco hasta que el sitio responde. ¿Cuánto ocupa un hueco una comprobación cuando el sitio rechaza la conexión, y cuánto cuando el sitio la acepta y luego no dice nada?

## 2

El enunciado ya te dice cuánto vale la pena esperar una comprobación: pasados 2 segundos, el sitio cuenta como caído. Un Worker que sigue esperando después de eso no aprende nada, y su hueco le falta a la siguiente comprobación de la cola. Abandona la llamada y deja que la comprobación registre «caído».

## 3

Un Scheduler cron publica en una Queue RabbitMQ. Una sola tarjeta Worker Celery la consume: 8 instancias, una concurrencia de 64, un tiempo de servicio de 5 ms y un timeout de llamada de 2000 ms. Escribe los resultados en una Time-Series Database InfluxDB.
