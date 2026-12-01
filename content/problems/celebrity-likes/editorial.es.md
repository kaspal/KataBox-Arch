# Solución comentada

## Adónde va la carga

En una tarde cualquiera la carga es de 2000 «me gusta» y 6000 lecturas de contador por segundo, repartidas entre un millón de publicaciones. La publicación más popular se lleva un 7 %. Cualquier almacén razonable lo aguanta.

La famosa cambia la forma, no solo el tamaño. La prueba oculta multiplica el tráfico por 4 durante 30 segundos, a partir del segundo 20, y hace la popularidad mucho más empinada (Zipf 1,6). Ahora una sola publicación se lleva un 44 % de todo: unos 3500 «me gusta» y 10 500 lecturas de contador por segundo, todos sobre una misma clave.

Una base de datos particionada (Cassandra, DynamoDB) reparte las claves entre particiones, pero una clave vive exactamente en una. Su capacidad es la de una partición, tenga la tabla las particiones que tenga. Esa es la trampa: la carga total cabe, y una clave no.

## El diseño de referencia

Un AWS ALB manda el tráfico a 5 Go App Servers. Cada «me gusta» se publica en un stream Kafka con 32 particiones. 4 workers Celery, los agregadores, con 1 ms de trabajo por «me gusta», lo consumen y escriben el contador de la publicación en una Redis Cache usada como almacén. Los App Servers leen los contadores de la misma Redis. Una tarjeta Redis sirve todas sus claves desde un mismo sitio, así que la publicación caliente puede usar la tarjeta entera, y el contador que actualizan los «me gusta» es el mismo que ven los lectores.

Cuesta unos 832 $ al mes: 350 $ los App Servers, 280 $ los agregadores, 153 $ Kafka, 25 $ el ALB y 24 $ Redis. Una tarde cualquiera tiene un p95 de unos 18,6 ms, con los App Servers ocupados un 17 %, los agregadores un 22 % y Redis un 9 %.

«Una famosa publica una foto» pasa sin errores y con un p95 de unos 19,0 ms. Los App Servers llegan a estar ocupados un 43 %, los agregadores un 56 % y Redis un 22 %. El sesgo no cambia nada para Redis, porque ninguna clave tiene una parte de la tarjeta más pequeña que otra.

Estas propiedades cambian respecto a su valor por defecto:
- **32 particiones en Kafka** (por defecto, 6). Un stream entrega un mensaje por partición a la vez. Con 6, una tarde cualquiera ya acumula retraso (un p95 de unos 6,0 s), y la prueba de la famosa falla con un 7,8 % de errores.
- **Agregadores: 4 instancias y 1 ms de trabajo** (por defecto, 2 y 100 ms). Sumar uno a un contador es un trabajo diminuto; 4 instancias con la concurrencia por defecto de Celery, 8, dan 32 huecos, uno por partición.
- **5 instancias de App Server** (por defecto, 2). Las 32 000 peticiones por segundo del pico las dejan ocupadas menos de la mitad.
- **TTL de Redis de 86 400 s** (por defecto, 300 s). Un contador es la única copia de la cuenta, así que no debe caducar.

Aquí no hay reto de coste: ningún diseño que superara las dos pruebas se quedó por debajo del 80 % del coste de la referencia.

## Por qué falla el primer intento

El primer intento obvio mantiene los mismos App Servers, el mismo stream y los mismos agregadores, y guarda los contadores en Cassandra con 2 particiones: cada «me gusta» incrementa la fila de la publicación, y los contadores se leen de la misma tabla. Cuesta unos 1308 $ al mes y supera una tarde cualquiera con un p95 de unos 23,6 ms, con Cassandra ocupada un 45 %.

La prueba de la famosa falla con un 28,4 % de errores y un p95 de unos 23,2 s. Cassandra está ocupada un 75 % de media, lo que oculta lo que pasa de verdad: la partición que guarda la publicación caliente está llena y descarta peticiones, mientras la otra tiene sitio. Los agregadores esperan a la partición llena, el stream se atasca, y las lecturas del contador de la publicación caliente fallan con ella.

Más particiones no ayudan. Con 8 particiones los contadores cuestan unos 2808 $, por encima del presupuesto, y la prueba de la famosa sigue fallando con un 8,2 % de errores, mientras Cassandra solo está ocupada un 24 % de media. La clave caliente sigue viviendo en una sola partición.

La idea es esta: cuando una clave se lleva una gran parte del tráfico, importa más la capacidad por clave que la capacidad total. Cuéntala en un sitio donde una sola clave pueda usar la máquina entera, detrás de un registro que guarde cada «me gusta», y léela del mismo sitio.

## Lo que el simulador deja fuera

Los agregadores reales suman muchos «me gusta» en memoria y escriben un solo incremento por publicación cada segundo o así, lo que reduce las escrituras de una publicación caliente de miles a una por segundo; el simulador escribe el contador una vez por «me gusta», así que la referencia dimensiona Redis para cada «me gusta». No se modelan el reparto de un contador caliente entre varias claves (write sharding) ni la réplica de una clave caliente de lectura. Aquí Redis no tiene persistencia: si muere, habría que reconstruir los contadores desde el stream, y eso no se prueba.

## Para probar

- Dale 8 particiones a la Cassandra del primer intento y ejecuta la prueba oculta. Compara la ocupación media con los errores.
- Vuelve a poner las particiones de Kafka de la referencia en 6 y ejecuta una tarde cualquiera.
- Lee los contadores de una caché delante de Cassandra pero sigue escribiéndolos ahí. ¿Qué mitad del tráfico de la publicación caliente sigue fallando?
