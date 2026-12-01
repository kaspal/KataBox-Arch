# Editorial

## Hacia dónde va la carga

Los bytes son la parte fácil. Cada tarjeta de nodos de datos (aquí MinIO) tiene unos 1000 huecos de petición y responde en unos 50 ms, así que dos tarjetas atienden las 5400 lecturas y escrituras de un día normal ocupadas en torno al 16 % cada una.

El índice de claves es la parte difícil, porque todas las peticiones pasan por él. Una lectura busca una clave una vez, una consulta de metadatos una vez, y una escritura dos veces (reservar y después confirmar). En un día normal son 3600 + 600 + 2 × 1800 = 7800 operaciones por segundo en el índice.

La prueba oculta, «Un cliente inunda un solo bucket», dura 60 segundos con 5 veces las escrituras: 9000 escrituras por segundo, es decir, 18 000 escrituras en el índice más 4200 lecturas del índice, unas 22 200 operaciones por segundo en el índice. Además hace la popularidad más pronunciada (Zipf 1,0 en lugar de 0,8): los objetos del bucket inundado son las claves con más movimiento. Casi toda la carga nueva son escrituras, y en una base de datos SQL todas las escrituras van al único primario.

## El diseño de referencia

Un AWS ALB reparte las peticiones entre el front-end de almacenamiento (Go, 20 instancias). El front-end guarda el índice de claves en Cassandra con 6 particiones y los bytes en dos tarjetas MinIO de nodos de datos.

El índice se particiona por un hash de la clave completa del objeto. Así, aunque un bucket se lleve la mayoría de las escrituras, sus objetos caen en las 6 particiones, y cada partición recibe más o menos una sexta parte de la carga. Una partición sigue guardando claves enteras, así que los objetos con más movimiento se acumulan en la partición que los tenga; por eso la referencia deja margen en lugar de llevar las particiones casi llenas.

Cuesta unos 3065 $ al mes: Cassandra 1500 $, el front-end 1400 $, los nodos de datos 140 $ y el ALB 25 $. «Un día normal» pasa sin errores y con un p95 de unos 146,0 ms (lo marcan los nodos de datos, no el índice). Cassandra está ocupada en torno al 15 % y el front-end en torno al 32 %.

«Un cliente inunda un solo bucket» pasa sin errores y con un p95 de unos 151,9 ms. Cassandra está ocupada de media en torno al 42 %, el front-end en torno al 75 % y cada tarjeta de nodos de datos en torno al 38 %.

Estas propiedades cambian respecto a su valor por defecto:
- **Particiones de Cassandra 6** (por defecto 4). Con 4 la inundación sigue pasando, pero Cassandra está ocupada de media en torno al 63 %, y la partición con las claves de más movimiento va más cargada que eso. Con 2 falla con cerca del 24,6 % de errores.
- **Instancias del front-end 20** (por defecto 2). Cada petición ocupa un hueco del front-end mientras el índice y un nodo de datos responden, unos 60 ms para una lectura o una escritura. La inundación trae unas 13 200 peticiones por segundo, así que necesita varios cientos de huecos ocupados a la vez; 20 instancias Go tienen 1280.

Un índice SQL fragmentado funciona por la misma razón. PostgreSQL con 4 fragmentos (unos 2605 $ al mes para todo el diseño) pasa la inundación con el índice ocupado en torno al 36 %. La idea es particionar, no el producto.

## Por qué falla el primer intento

El primer diseño obvio tiene la misma puerta de entrada, el mismo front-end y los mismos nodos de datos, con el índice de claves en una sola base de datos PostgreSQL. Cuesta unos 1825 $ al mes y pasa «Un día normal» con un p95 de unos 151,9 ms. PostgreSQL ya está ocupada en torno al 50 %.

La inundación lo rompe. 22 200 operaciones por segundo en el índice se encuentran con una base de datos de 100 conexiones y unos 5 ms por operación. PostgreSQL está ocupada al 100 % y descarta peticiones, y falla cerca del 35,3 % de todas las peticiones. A los nodos de datos no les pasa nada: están ocupados en torno al 29 %.

Las réplicas de lectura no lo salvan. Con dos réplicas (unos 2345 $ al mes) las lecturas salen del primario, pero las 18 000 escrituras por segundo siguen yendo todas a él: el primario está ocupado al 100 %, el front-end se queda sin huecos esperándolo y falla cerca del 18,7 % de las peticiones.

DynamoDB también es un almacén particionado, pero falla de otra manera. Con 32 particiones, su precio por petición deja el diseño en unos 8887 $ al mes, por encima del presupuesto, y la inundación sigue fallando con cerca del 19,0 % de errores: una partición de DynamoDB acepta unas 900 escrituras por segundo en este modelo, y las claves con más movimiento del bucket inundado necesitan más de lo que da una partición.

La idea es esta: un almacén de objetos es un índice de claves con bytes colgados. Todas las peticiones pasan por el índice, así que el límite lo pone el índice, no los discos, y una ráfaga de escrituras de un cliente tiene que repartirse entre muchas máquinas.

## Lo que el simulador deja fuera

Los almacenes de objetos reales mantienen el índice ordenado por clave para que listar un prefijo sea barato, lo que pone un prefijo caliente en un solo rango; detectan los rangos calientes y los dividen, lo que tarda minutos. El simulador reparte las claves entre particiones por hash, como haría un índice particionado por hash, así que listar un bucket no se modela (necesitaría consultar todas las particiones). Tampoco se modelan el tamaño de los bytes ni la red: una escritura grande tarda lo mismo que una pequeña. Quedan fuera la replicación de los bytes en varios nodos de datos para la durabilidad y la limpieza de las escrituras que reservaron una clave pero nunca la confirmaron.

## Cosas que probar

- Pon las particiones de Cassandra de la referencia en 2 y ejecuta la prueba oculta.
- Cambia el índice por PostgreSQL con dos réplicas de lectura. ¿Qué tarjeta está llena, y por qué no ayudan las réplicas?
- Prueba PostgreSQL con 4 fragmentos en lugar de Cassandra. Compara el coste y la ocupación.
