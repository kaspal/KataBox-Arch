# Editorial

## Dónde se va el tiempo

En el pico llegan 225 búsquedas y 25 rastreos por segundo. Los rastreos son poco trabajo para el almacén; las búsquedas deciden el diseño.

Una búsqueda en el catálogo busca palabras en cualquier parte del nombre o la descripción de una tabla. En SQL eso es `LIKE '%palabra%'`, y un comodín al principio no puede usar un índice normal: cada búsqueda lee los 2,5 MB de metadatos, unos 200 ms de mediana. Una tarjeta PostgreSQL ejecuta 100 consultas a la vez, así que termina como mucho unas 100 ÷ 0,2 = 500 búsquedas por segundo, y solo si todas las conexiones están ocupadas todo el tiempo. En un día normal, 225 por segundo mantienen ocupadas unas 45 conexiones. El lunes por la mañana, 2,5 × 225 ≈ 560 por segundo necesitan unas 112: más de las que tiene la tarjeta.

Un Índice de búsqueda hace esa lectura una sola vez, cuando un rastreador escribe los metadatos de la tabla, y después responde una búsqueda en unos 20 ms. Una tarjeta Elasticsearch tiene 26 hilos de búsqueda (2 shards de 13), así que termina unas 1300 búsquedas por segundo, a un precio parecido.

Las búsquedas no tienen un punto caliente que cachear: 2 000 000 de búsquedas distintas con una popularidad plana (Zipf 0,6) hacen que casi cada búsqueda sea nueva. Por eso este problema no tiene caché.

Los rastreos son una cuestión de dimensionamiento. Un rastreo ocupa un hueco del conector mientras responde la API de la fuente (unos 150 ms de mediana, con una cola lenta) y mientras se guarda la escritura: unos 0,3 s de media. 25 rastreos por segundo mantienen ocupados unos 8 huecos; cuando se conecta un almacén de datos nuevo, cinco veces los rastreos mantienen ocupados unos 40.

## El diseño de referencia

Un AWS ALB envía las búsquedas a 2 App Servers Go, que las ejecutan en un Índice de búsqueda Elasticsearch con sus valores por defecto. Un Planificador Airflow publica las tablas que hay que rastrear en una Cola RabbitMQ. Kafka Connect, con 2 instancias y una concurrencia de 32 (64 huecos), toma cada tabla de la Cola, pregunta por ella a la API de metadatos de la fuente y escribe la respuesta en el mismo Elasticsearch.

Cuesta unos 645 $ al mes: 250 $ de Elasticsearch, 140 $ de los App Servers, 140 $ de Kafka Connect, 70 $ de RabbitMQ, 25 $ del ALB y 20 $ de Airflow.

En "Un día laborable normal" el p95 es de unos 240 ms, sin errores. Ese p95 viene de los rastreos, medidos hasta completar; una búsqueda responde en unas decenas de milisegundos. Elasticsearch está ocupado en torno al 23 % y Kafka Connect en torno al 12 %.

"Lunes por la mañana: dos veces y media las búsquedas" lanza unas 560 búsquedas por segundo durante 90 s. Elasticsearch está ocupado en torno al 54 %, y el p95 es de unos 93 ms (las búsquedas son ahora una parte aún mayor de las peticiones), sin errores.

"Se conecta un almacén de datos nuevo: cinco veces los rastreos" lanza 125 rastreos por segundo durante 90 s. Kafka Connect está ocupado en torno al 60 %, Elasticsearch en torno al 32 %, y el p95 es de unos 489 ms, sin errores y sin rastreos perdidos.

Por qué Kafka Connect tiene 2 instancias con una concurrencia de 32: con sus valores por defecto (1 instancia, 4 huecos) no da abasto ni en un día normal, porque hacen falta unos 8 rastreos en curso. La Cola guarda el resto, no se pierde nada, pero el p95 sube a unos 27 s. Con 1 instancia de 32 huecos pasa el día normal, y el almacén nuevo falla con un p95 de unos 16 s: 40 rastreos en curso necesitan más de 32 huecos.

Para el reto de coste, la búsqueda no encontró ningún diseño por debajo del 80 % del coste de la referencia que pase todas las pruebas (el mejor fue de 555 $, el 86 %), así que este problema no tiene reto.

## Por qué falla el primer intento

Un primer intento habitual deja el catálogo donde suelen vivir las tablas: una Base de datos SQL PostgreSQL. Los App Servers buscan en ella con `LIKE`, y los mismos rastreadores escriben en ella. Cuesta unos 655 $, más o menos lo mismo que la referencia, y pasa "Un día laborable normal" con un p95 de unos 632 ms. PostgreSQL está ocupado en torno al 56 %.

El lunes por la mañana se viene abajo. Unas 560 búsquedas por segundo, cada una ocupando una conexión unos 200 ms, necesitan más conexiones de las que tiene PostgreSQL. Su cola se llena, los App Servers lo esperan hasta quedarse sin huecos propios, y falla en torno al 27,1 % de las peticiones, con un p95 de unos 3,3 s. Los rastreadores van bien; es el almacén el que no puede con las lecturas.

Más bases de datos son una salida cara. Una réplica de PostgreSQL (las lecturas se reparten entre las dos) cuesta unos 915 $ y sigue fallando el lunes con un 10,3 % de errores, porque ahora los 2 App Servers se quedan sin huecos mientras esperan unos 200 ms en cada búsqueda. Con un tercer App Server pasa, por unos 985 $ al mes, por encima del presupuesto de 900 $. Más App Servers solos no sirven: con 4 y un solo PostgreSQL, el lunes falla en torno al 83,3 % de las peticiones.

La idea es esta: buscar una palabra en cualquier parte de una descripción es, en una base de datos, una lectura completa del catálogo, cada vez. Un índice de búsqueda hace esa lectura una sola vez, cuando se escriben los metadatos, así que los conectores que rastrean las fuentes deberían escribir en el índice, y las búsquedas deberían ejecutarse ahí.

## Lo que el simulador deja fuera

La relevancia, el orden de los resultados, los sinónimos y la tolerancia a erratas no se simulan: una búsqueda es solo una llamada de 20 ms que devuelve 6 KB. El coste de un escaneo `LIKE` se modela como un tiempo que crece con los datos leídos; uno real también depende de cómo está organizada la tabla y de la caché. La búsqueda de texto completo de PostgreSQL (`tsvector` con un índice GIN) evitaría el escaneo, pero el simulador no la distingue de un escaneo `LIKE`, así que este problema usa un Índice de búsqueda. El linaje, las estadísticas de uso, los permisos de acceso y los perfiles por columna, que los catálogos reales también recogen, no forman parte de este problema. La API de cada fuente es un solo proveedor con una sola latencia; las fuentes reales tienen cada una sus propios límites. El precio de Kafka Connect es una cifra didáctica.

## Cosas que probar

- Devuelve Kafka Connect a sus valores por defecto y ejecuta "Un día laborable normal". Mira cómo crece la cola pendiente.
- Dale al primer intento una réplica de PostgreSQL, y luego un tercer App Server. Compara el coste con la referencia.
- Baja Elasticsearch a 1 shard (13 hilos) y calcula si las 560 búsquedas por segundo del lunes siguen cabiendo.
