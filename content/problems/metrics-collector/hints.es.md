## 1

Multiplica las series por diez y divídelas entre los nodos. ¿Cuántos nodos de base de datos de series temporales harían falta para quedar por debajo del doble del límite, y cuánto costarían frente al presupuesto?

## 2

No puedes pagar una base de datos lo bastante grande para un error que dura 20 segundos. Lo que sí puedes hacer es que no se pierda nada mientras dura. Una escritura rechazada que el agente estaba esperando es un lote descartado. Una escritura rechazada que salió de un stream se reintenta más tarde, y el registro se queda en el stream hasta que entra.

## 3

Detrás de un NGINX Load Balancer, haz que una pasarela Go App Server (2 instancias) publique cada envío en un Apache Kafka Stream con 96 particiones. Cuatro Celery Workers (concurrencia 16, tiempo de servicio 5 ms) lo consumen y escriben en una base de datos de series temporales Grafana Mimir con 2 instancias. La pasarela también sirve las lecturas de los paneles desde la base de datos.
