## 1

Una base de datos particionada reparte sus claves entre sus particiones, pero cada clave vive exactamente en una de ellas. ¿Qué pasa cuando una clave se lleva casi la mitad de todo el tráfico? ¿Le ayudarían a esa clave más particiones?

## 2

El contador de la publicación caliente necesita un sitio cuya capacidad no se reparta por clave: un almacén en memoria, donde una sola clave puede usar la tarjeta entera. Escribe ahí los contadores desde los consumidores del stream, y lee los contadores del mismo sitio, porque las lecturas de la publicación caliente están tan concentradas como sus «me gusta». Después dimensiona el stream: entrega un mensaje por partición a la vez, así que sus particiones limitan cuántos «me gusta» se cuentan a la vez.

## 3

Pon un AWS ALB delante de 5 Go App Servers que publiquen cada «me gusta» en un stream Kafka con 32 particiones. 4 workers Celery con 1 ms de trabajo por «me gusta» (32 huecos, uno por partición) lo consumen y escriben el contador en una Redis Cache usada como almacén, con un TTL de 86 400 s. Los App Servers leen los contadores de la misma Redis. No hace falta ninguna base de datos para los contadores.
