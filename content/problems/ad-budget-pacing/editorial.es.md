# Solución comentada

## Adónde va la carga

A 20 000 peticiones por segundo, unas 19 200 son consultas de presupuesto y unas 800 son registros de gasto. Las consultas tienen que ser rápidas: un servidor de anuncios que espera a su presupuesto pierde la subasta. El gasto puede esperar un momento, pero no mucho, porque cada segundo que el presupuesto va por detrás es un segundo en que la campaña sigue pujando con dinero que ya ha gastado.

La trampa es la forma del tráfico. El presupuesto de una campaña es un solo número, así que en una base de datos es una sola fila. Cada consulta la lee y cada impresión la cambia. En una hora normal, la campaña más activa se lleva más o menos una décima parte del tráfico. Cuando lanza una gran marca con un Zipf de 1,6, su campaña se lleva casi la mitad, toda en el único shard que guarda su fila.

## El diseño de referencia

Un AWS ALB reparte las peticiones de las exchanges entre 6 servidores de anuncios Go. Una consulta lee el presupuesto restante de la campaña de una Dragonfly Cache con un TTL de 86 400 s, un día, la vida de un presupuesto diario. Una impresión ganada se publica en un stream Kafka con sus valores por defecto, y el servidor de anuncios responde al momento.

Un Stream Processor Flink con 2 instancias consume el stream con ventanas fijas de 1 s. El tiempo de evento de cada registro lo mete en una ventana; los resultados de la ventana van a la caché cuando se cierra, 1 s después de terminar (la marca de agua). Eso deja el presupuesto entre 1 y 2 s por detrás del gasto. Una impresión en app que llega cuando su ventana ya se cerró la sigue actualizando, durante hasta 60 s (el retraso permitido), así que los móviles que llegan tarde siguen contando.

La caché es Dragonfly y no Redis porque una ventana se cierra con todas sus escrituras a la vez. Redis tiene un solo hilo: con una Redis Cache en el mismo diseño, unas 13 534 de esas escrituras se descartaron en una hora normal y hubo que reintentarlas desde el stream, y algunas consultas fallaron detrás de ellas. Los hilos de Dragonfly aguantan la ráfaga.

Cuesta unos 762 $ al mes: 420 $ los servidores de anuncios, 153 $ Kafka, 140 $ Flink, 25 $ el ALB y 24 $ la caché. En una hora normal el p95 es de unos 23,2 ms y el p99 de unos 1,48 s. Cuando lanza la gran marca, con el doble de tráfico durante 20 s y un Zipf de 1,6, no cambia nada: el p95 se queda en unos 23,2 ms y los servidores de anuncios pasan de un 37 % a un 50 % de ocupación. La campaña caliente es ahora solo una clave popular en una caché y una clave activa en una ventana, y ninguna de las dos tiene una fila por la que pelear.

«Los móviles recuperan la conexión» manda 20 veces los registros en app que llegan tarde. Admite un p95 de 10 s, porque los registros de gasto son ahora mucho más del 4 % del tráfico, y juzga el gasto tardío. El retraso permitido de 60 s cubre la cola larga de los móviles, y la prueba pasa con el p99 todavía en unos 1,48 s.

Los ajustes de la ventana quedan entre dos límites, y cada uno es una prueba oculta:
- Sin retraso permitido, los registros en app llegan cuando su ventana ya está cerrada y se quedan fuera: incluso una hora normal supera el límite del 1 % de gasto tardío.
- Con un retraso permitido de 10 s, una hora normal pasa, pero «Los móviles recuperan la conexión» falla.
- Esperar a los móviles en su lugar, con una marca de agua de 30 s, pone el p99 en unos 30,7 s. Con ventanas de 60 s queda en unos 48,3 s. El presupuesto iría un minuto por detrás.

Para el reto de coste, un diseño de prueba cuesta 381 $, el 50 % de la referencia. Prescinde del stream: 5 servidores de anuncios restan ellos mismos el precio de cada impresión del contador de la campaña en una Dragonfly Cache pequeña, sin ventanas. También saca el presupuesto de SQL, y aquí pasa: una clave de caché aguanta sin problema el lanzamiento de la marca, y sin ventanas nada llega nunca tarde. Lo que pierde es el registro del gasto. El contador vive solo en la memoria de la caché, así que un reinicio pierde el gasto del día, y facturación y auditoría no tienen nada que volver a procesar; el simulador no prueba ninguna de las dos cosas.

## Por qué falla el primer intento

Un primer intento habitual guarda los presupuestos en una tabla SQL repartida por campaña: Citus con sus 4 shards. Cada consulta lee la fila de la campaña, y cada impresión resta su precio de esa fila antes de que el servidor de anuncios responda. 8 servidores de anuncios Go con una concurrencia de 128 aseguran que los servidores de anuncios no sean el límite. Cuesta unos 845 $, y una hora normal pasa: un p95 de unos 29,9 ms, un p99 de unos 41,1 ms y la base de datos ocupada alrededor de un 35 %.

Cuando lanza la gran marca, falla un 7,7 % de las peticiones. La base de datos solo está ocupada alrededor de un 44 % de media; el shard que guarda la fila de la marca está lleno, y los otros tres tienen sitio. Doblar los shards a 8 no ayuda: cuesta 1105 $, por encima del presupuesto, y sigue fallando un 5,3 % de las peticiones, porque la fila caliente sigue viviendo en un solo shard.

La idea: un único número que todos leen y todos cambian es una fila caliente, y ningún reparto en shards parte una fila. Sácalo del camino de la petición. Lee una copia de una caché, manda los cambios a un stream y deja que un único consumidor los sume en ventanas cortas. Dimensiona las ventanas según cuánto puede ir el presupuesto por detrás, y el retraso permitido según lo tarde que llegan los informes más lentos.

## Lo que el simulador deja fuera

Un pacer real escribe un total por campaña y ventana; aquí cada registro de una ventana se escribe en la caché cuando la ventana se cierra, y por eso importa la ráfaga de escrituras. No se simulan los bloqueos de fila: la fila caliente aparece como el único shard que la guarda llenándose. No se simulan la aritmética del presupuesto, el gasto de más en sí ni la curva de ritmo a lo largo del día; el p99 representa cuánto va el presupuesto por detrás. Tampoco se simula el conteo exactamente una vez.

## Para probar

- Cambia la Dragonfly Cache por Redis y mira las escrituras descartadas de la caché en una hora normal.
- Pon el retraso permitido en 10 s y ejecuta «Los móviles recuperan la conexión».
- En el primer intento, sube los shards a 16 y ejecuta el lanzamiento. Luego mira la factura.
