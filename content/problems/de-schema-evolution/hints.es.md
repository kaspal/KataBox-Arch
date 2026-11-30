## 1

Sigue un evento malo. El servicio de pedidos lo publica y sigue adelante: por lo que sabe, todo va bien. El actualizador de seguimiento no puede decodificarlo y no se lo salta. ¿Qué pasa con los eventos que hay detrás en la misma partición, y a cuántas particiones llega una quinta parte de 400 eventos por segundo?

## 2

Revertir la versión detiene los eventos malos nuevos, pero los que ya están en el stream se quedan ahí, a la cabeza de sus particiones. La solución es que no entren en el stream. La tarjeta Stream puede validar cada mensaje contra un registro de esquemas al publicar: un evento incompatible se rechaza ahí, y el servicio de pedidos recibe un error en el acto, donde el equipo que hizo el cambio puede verlo.

## 3

Un AWS ALB delante de 2 Servidores de aplicaciones Go que publican en un Stream Apache Kafka con 96 Particiones y "Validar esquemas al publicar (registro de esquemas)" activado. 12 Workers Celery (96 huecos) lo consumen y escriben en una tabla Amazon DynamoDB con una arista Query.
