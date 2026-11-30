# Solución comentada

## Adónde va la carga

Con 15 000 peticiones/s, unas 14 985 son comprobaciones de claves y solo unas 15 son revocaciones. Un miembro PostgreSQL atiende 100 consultas a la vez, de unos 5 ms cada una, unas 20 000 por segundo, así que un miembro aguanta un día normal. Un lanzamiento que triplica el tráfico durante 25 segundos manda 45 000 comprobaciones por segundo, más de las que pueden responder dos miembros. Las 200 000 claves de 1 KB ocupan unos 200 MB, así que una Cache de 2 GB, el tamaño por defecto, las guarda todas.

Con una Cache, la velocidad es fácil. Lo difícil es cuánto puede vivir una clave en caché, porque una clave revocada sigue funcionando hasta que caduca su copia en caché.

## El diseño de referencia

Un Load Balancer AWS ALB manda cada comprobación a un App Server Go, la Key check API, con 8 instancias. Lee primero una Cache Redis, con el TTL a 2 segundos; un fallo de caché lee una sola base de datos PostgreSQL y llena la Cache. Las revocaciones escriben en esa base de datos. Cuesta unos 869 $ al mes, con un p95 de cerca de 24 ms y casi ninguna comprobación obsoleta en un día normal.

Las propiedades que cambian:

- **Instancias del App Server: 8** (por defecto 2). Cada instancia tiene 64 huecos, así que 8 dan 512. A lo largo de la prueba del lanzamiento están ocupados a la mitad, lo que deja margen para los huecos retenidos mientras un fallo de caché espera a la base de datos.
- **TTL de la Cache: 2 segundos** (por defecto 300). Esta es la lección. Incluso con 2 segundos, las claves más usadas se leen miles de veces por cada llenado, así que la base de datos está ocupada menos de un tercio en un día normal. Una clave revocada puede aceptarse como mucho 2 segundos.

«El lanzamiento de un cliente triplica el tráfico» triplica las llegadas desde el segundo 20, durante 25 segundos. La Cache responde la mayoría de las comprobaciones, la base de datos está ocupada menos de la mitad a lo largo de la ejecución, y el p95 es de unos 24 ms, sin errores.

«Una filtración: todos rotan sus claves» multiplica las revocaciones por 20, hasta unas 300 por segundo. Más comprobaciones caen sobre una clave entre su revocación y el final de la vida de su copia en caché. Con un TTL de 2 segundos, cerca del 0,3 % de las comprobaciones son obsoletas, una décima parte del límite del 3 %. Con 5 segundos es cerca de un 1 %, y con 10 segundos cerca de un 1,4 %. Con 30 segundos es cerca de un 4,9 %, y con los 300 segundos por defecto, cerca de un 7,6 %: los dos fallan.

## Por qué falla el primer intento

Un primer intento habitual no tiene Cache: el mismo Load Balancer y las 8 instancias Go, que leen un primario PostgreSQL y una réplica de lectura unidos por un enlace Replicate, para que las lecturas se repartan entre los dos. Cuesta unos 1105 $ al mes y supera «Un día normal» con un p95 de cerca de 29 ms. Cada comprobación es una consulta, y cada miembro está ocupado a la mitad.

También supera la prueba de la filtración: sin copias en caché, casi nada es obsoleto. Donde falla es en el lanzamiento. 45 000 consultas por segundo son más que las 40 000 de los dos miembros, las consultas esperan, los huecos del App Server se llenan mientras esperan y falla cerca del 22 % de las peticiones, con un p95 de cerca de 164 ms. Una segunda réplica costaría otros 260 $ al mes y la base de datos seguiría cargando con todas las comprobaciones.

La lección: una Cache convierte un pico de llamadas en un pico de aciertos de caché, no de consultas a la base de datos. El precio es la obsolescencia, y el TTL es cuánta aceptas.

## Lo que el simulador deja fuera

Los servicios de claves reales suelen enviar las revocaciones a los gateways, o borrar la clave en caché cuando se revoca, para que la Cache no la sirva nunca más. La Cache cache-aside del simulador no invalida al escribir: solo el TTL limita cuánto vive una copia vieja, y ese es el equilibrio que mide este problema.

## Para probar

- Vuelve a poner el TTL en 300 segundos y ejecuta «Una filtración: todos rotan sus claves».
- Borra la Cache y ejecuta «El lanzamiento de un cliente triplica el tráfico».
- Pon el TTL en 1 segundo y mira la carga de la base de datos en un día normal.
