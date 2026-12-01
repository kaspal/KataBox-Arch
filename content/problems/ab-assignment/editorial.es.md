# Solución comentada

## Adónde va la carga

Con 10 000 peticiones por segundo, 9800 piden las variantes de un usuario y 200 traen un lote de exposiciones. En un gran lanzamiento, 2,5 veces eso: 24 500 peticiones de variantes por segundo.

La variante tiene que ser estable: el mismo usuario, la misma variante, siempre. La forma obvia de conseguirlo es guardar la asignación de cada usuario y leerla de nuevo, lo que pone una consulta a la base de datos delante de cada página vista. Pero la estabilidad no necesita almacenamiento. Un hash del id del usuario y el id del experimento cae siempre en el mismo grupo, y las reglas del experimento dicen qué grupos reciben qué variante. Con las reglas en memoria, el App Server responde sin ninguna llamada. Las reglas cambian unas pocas veces al día, y para eso está un servicio de configuración: envía cada cambio a todos los App Servers, y ninguna petición lo espera.

Las exposiciones son la otra mitad. 200 lotes por segundo no es mucho, pero se escriben, no se leen, y su sitio es donde trabaja el equipo de datos: el lago. Pueden esperar un poco; una página vista no puede esperarlas a ellas. Son solo el 2 % de las peticiones, así que la p95 nunca las ve: el límite de p99 de 1000 ms es donde se nota una canalización de exposiciones lenta.

## El diseño de referencia

Un Client pasa por un AWS ALB hasta 3 Go App Servers. Estos guardan las reglas de los experimentos en memoria, entregadas por una tarjeta Config de LaunchDarkly a su lado, y calculan cada asignación con un hash: la petición de asignación no hace ninguna llamada. Los lotes de exposiciones se publican en un Stream Apache Kafka con 96 particiones; Kafka Connect, 3 instancias con concurrencia 32 (96 huecos), los consume y los escribe en una Lakehouse Table Apache Iceberg. Cuesta unos 854 $ al mes: el almacenamiento de Iceberg 236 $, los App Servers 210 $, Kafka Connect 210 $, Kafka 153 $, el ALB 25 $ y LaunchDarkly 20 $.

Las propiedades cambiadas respecto a sus valores por defecto: 3 instancias de App Server, para aguantar el lanzamiento (ocupadas en torno al 55 % con 2,5 veces el tráfico); 96 particiones en el Stream, porque un stream entrega un mensaje por partición cada vez y un lote pasa unos 0,12 s en Kafka Connect, con su propio trabajo y la escritura en el lago, así que las 6 particiones por defecto cargarían menos de 50 lotes por segundo, una cuarta parte de lo que llega; y la concurrencia 32 de Kafka Connect (en vez de 4), para que sus huecos igualen a las particiones.

«Un día normal» se supera con una p95 de unos 18,6 ms, una p99 de unos 120 ms (las exposiciones) y sin errores; los App Servers están ocupados en torno al 31 % y Kafka Connect en torno al 26 %.

«Un gran lanzamiento: 2,5 veces el tráfico durante 30 s» se supera igual, con una p95 de unos 18,6 ms y sin errores. Los App Servers llegan a estar ocupados en torno al 55 % y Kafka Connect en torno al 45 %: más páginas vistas solo significan más hashes.

«La base de datos cae durante 20 s» tumba todas las tarjetas SQL y NoSQL del segundo 20 al 40. La referencia no tiene ninguna en el camino de las peticiones, así que no pasa nada: ningún error, la misma p95.

«La tabla del lago va lenta durante 20 s» añade 2 s a cada escritura en la Lakehouse Table del segundo 20 al 40. Los lotes esperan en el Stream mientras Kafka Connect los va procesando (ocupado en torno al 59 % en la prueba), y llegan cuando la tabla vuelve a ir rápida. Las páginas vistas ni lo notan: la p99 queda en unos 217 ms, sin errores y sin lotes perdidos.

Para el reto de coste, la búsqueda no encontró ningún diseño por debajo del 80 % del coste de la referencia que supere todas las pruebas (el mejor quedó en el 98 %), así que este problema no tiene reto. Los App Servers aguantan el lanzamiento, y el Stream, el cargador y la tabla del lago llevan las exposiciones; quitar cualquiera de ellos hace fallar una prueba.

## Por qué falla el primer intento

Un primer intento habitual guarda la asignación de cada usuario en PostgreSQL: el App Server la lee en cada página vista y escribe cada lote de exposiciones en la misma base de datos. Usa el mismo ALB y 3 Go App Servers, cuesta unos 495 $ y supera «Un día normal» con una p95 de unos 28,8 ms. PostgreSQL ya está ocupado en torno al 65 % y los App Servers en torno al 71 %, porque cada uno mantiene ocupado su hueco mientras espera a la base de datos.

En el gran lanzamiento llegan 24 500 consultas por segundo. Cada una ocupa un hueco de App Server durante una ida y vuelta a la base de datos, los App Servers se quedan sin huecos y descartan peticiones, y el 31,4 % de las peticiones de la prueba falla. Añadir una réplica de lectura (755 $ en total) reduce a la mitad la carga de la base de datos, pero los App Servers siguen esperando en cada consulta y el lanzamiento sigue fallando, con un 31,2 % de errores.

Cuando la base de datos cae durante 20 s, falla cada página vista de esos 20 s, porque todas la necesitan: falla el 33,2 % de las peticiones de la prueba. La réplica tampoco ayuda aquí: la prueba tumba todas las tarjetas de base de datos.

Un segundo intento aprende media lección: calcula las asignaciones en el App Server, pero escribe él mismo los lotes de exposiciones en la Lakehouse Table, en línea. Cuesta unos 491 $ y supera las tres primeras pruebas. Cuando la tabla se ralentiza, cada escritura ocupa un hueco de App Server durante más de 2 s; 200 lotes por segundo ocupan unos 400 huecos, más que los 192 que tienen 3 App Servers, así que las páginas vistas no consiguen hueco, y falla el 19,5 % de las peticiones.

La idea es esta: estable no significa guardado. Calcula la asignación con un hash y reglas guardadas en memoria, para que ninguna base de datos esté delante de cada página vista, y envía el registro de exposiciones, que es de mucho volumen, por un stream, para que un almacén lento solo retrase el análisis.

## Lo que el simulador deja fuera

Aquí la tarjeta Config no está en el camino de ninguna petición: representa las reglas que guarda cada App Server, y en este problema no se simula el envío de reglas nuevas. Cambiar el reparto de tráfico de un experimento mueve a algunos usuarios entre variantes; las plataformas reales mantienen estable el hash y solo mueven los grupos que cambian. No se simulan las reglas de segmentación (país, plan, solo usuarios nuevos), la exclusión mutua entre experimentos ni la estadística de los resultados. Cada lote de exposiciones es una escritura de unos 16 KB; en este problema no se juzgan el tamaño de los archivos ni la compactación del lago.

## Para probar

- Conecta los App Servers de la referencia directamente a la Lakehouse Table, quita el Stream y Kafka Connect, y ejecuta «La tabla del lago va lenta durante 20 s». Mira los huecos de los App Servers.
- Vuelve a poner el Stream con 6 particiones y ejecuta «Un día normal». ¿Qué tarjeta es ahora el límite, y adónde va la p99?
- Añade PostgreSQL a la referencia y conecta los App Servers a él. Aunque no cambies nada más, ¿qué le pasa a la p95, y a «La base de datos cae durante 20 s»?
