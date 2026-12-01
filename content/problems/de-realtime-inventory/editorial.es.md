# Solución comentada

## Adónde va la carga

Las lecturas son el número grande y la parte fácil: unas 5000 consultas de stock por segundo, casi todas respondidas por Redis en mucho menos de un milisegundo. Lo difícil es lo vieja que está la copia de Redis cuando un comprador la lee.

Un recuento está obsoleto desde que su cambio se confirma hasta que el modelo de lectura lo tiene. Así que las lecturas obsoletas salen de dos números: cuántos cambios están esperando en cada momento, y con qué frecuencia leen los compradores esos artículos. La ley de Little da el primero: cambios por segundo × lo que espera cada uno.
- **Refrescando una vez por minuto**, un cambio espera al final de su minuto más unos segundos, unos 35 s de media. En un día normal son 50 × 35 ≈ 1750 recuentos desfasados en cada momento; durante las rebajas, 1000 × 35 ≈ 35 000.
- **Aplicando cambio a cambio**, un cambio espera un viaje por el stream y el consumidor, unos 10 ms: en un día normal, menos de un recuento desfasado a la vez; durante las rebajas, unos 10.

Los artículos populares son los que los compradores consultan y los que se venden, así que los recuentos obsoletos son justo los que se están leyendo. Por eso un refresco que suena bastante frecuente deja tantas lecturas mal.

El segundo número es el rendimiento. Cada cambio ocupa un hueco del consumidor, y una partición del stream, unos 10 ms mientras el consumidor lee las reservas del artículo y escribe en Redis. Durante las rebajas llegan unos 1000 cambios por segundo: unos 10 en curso. Una tubería que lleve menos se queda atrás, los cambios hacen cola en el Stream, y cada uno de ellos llega tarde y su recuento está obsoleto mientras espera.

## El diseño de referencia

Un AWS ALB manda el tráfico a 2 Servidores de aplicaciones Go. Leen Redis en modo cache-aside, con PostgreSQL detrás, y confirman los cambios de stock en PostgreSQL. PostgreSQL publica cada cambio confirmado en un Stream Apache Kafka con 16 particiones. Apache Flink, 4 instancias con los 4 huecos por defecto cada una (16 huecos) y sin ventana, recoge cada cambio según llega, lee de PostgreSQL las reservas del artículo y escribe el nuevo recuento en Redis. Redis mantiene sus valores por defecto (2 GB, TTL de 300 s): una escritura de Flink refresca el recuento, y un recuento que nadie cambia se vuelve a leer de PostgreSQL cuando caduca.

Cuesta unos 882 $ al mes: 280 $ de Flink, 260 $ de PostgreSQL, 153 $ de Kafka, 140 $ de los Servidores de aplicaciones, 25 $ del ALB y 24 $ de Redis.

«Un día normal» tiene un p95 de unos 20 ms, sin errores, sin nada perdido y con un 0,00 % de lecturas obsoletas. «Rebajas de fin de semana: veinte veces los cambios de stock» tiene un p95 de unos 26 ms y un 0,05 % de lecturas obsoletas, con Flink ocupado un 63 % más o menos. Los cambios de stock son más o menos una décima parte del tráfico de las rebajas, así que su tiempo hasta terminar, desde la caja hasta que Redis tiene el cambio, está dentro de ese p95: decenas de milisegundos.

Tuvieron que crecer tanto las particiones como los huecos:
- Con los valores por defecto, 6 particiones y 2 instancias de Flink (8 huecos), los cambios de las rebajas hacen cola en el Stream: el p95 llega a unos 18,0 s y un 11,6 % de las lecturas son obsoletas. Spark Structured Streaming sin ventana da los mismos números.
- 4 instancias de Flink con 6 particiones no mejoran nada (18,0 s, 11,6 %): las particiones son el límite.
- 16 particiones con las 2 instancias de Flink por defecto llegan a unos 6,8 s y un 7,4 % de obsoletas: ahora el límite son los 8 huecos, ocupados al 100 %.
- 12 particiones y 3 instancias de Flink superan las pruebas (p95 de unos 27 ms), pero Flink está ocupado un 83 % más o menos; 16 y 4 dejan sitio para unas rebajas más grandes.

Este problema no tiene reto de coste: el diseño más barato que encontró la búsqueda cuesta unos 724 $, el 82 % de la referencia, por encima del 80 % que necesita un reto.

## Por qué falla el primer intento

Un primer intento habitual mantiene las mismas tarjetas pero trata el modelo de lectura como un informe: Spark Structured Streaming junta los cambios en ventanas de un minuto (Ventana Fija (tumbling), 60 s) y los escribe en Redis cuando se cierra cada minuto, como haría una tarea que consulta la base de datos cada minuto. Cuesta unos 742 $.

En un día normal pasa: hay unos 1750 recuentos desfasados en cada momento, y un 3,89 % de las lecturas son obsoletas, por debajo del límite del 5 %. El p95 es de unos 20 ms, porque lo dominan las lecturas.

Las rebajas lo rompen. Veinte veces los cambios dejan unos 35 000 recuentos desfasados a la vez, la mayoría de los artículos populares que los compradores están consultando: un 25,1 % de las lecturas son obsoletas, cinco veces el límite. Además, cada minuto la tarea aplica los cambios de un minuto de golpe, y sus lecturas de reservas llegan a PostgreSQL en una ráfaga que no puede encolar; las que rechaza se reintentan, así que no se pierde nada, pero el modelo de lectura tampoco está más fresco.

Ningún dimensionamiento arregla un intervalo de refresco. La idea es esta: un modelo de lectura está tan fresco como el camino que lo alimenta. Lee los cambios confirmados del log de la base de datos según ocurren, aplica cada uno por separado, y dimensiona las particiones del stream y los huecos de los consumidores para la hora de más trabajo, para que un cambio espere milisegundos, no hasta el minuto siguiente.

## Lo que el simulador deja fuera

El simulador mide un cambio de stock hasta que el modelo de lectura lo tiene, pero el p95 del primer intento se queda en unos 19 ms incluso en las rebajas: aquí, los cambios que esperan a su minuto no aparecen en ese percentil. Lo que muestra su retraso son las lecturas obsoletas, y por eso este problema las limita. Las lecturas obsoletas se cuentan cuando una lectura encuentra una copia más antigua que la última confirmación, sea cual sea el cambio: un recuento que pasó de 57 a 56 está tan obsoleto como uno que pasó de 1 a 0. Debezium no es una tarjeta aparte; sus instantáneas, offsets y reinicios no se simulan, y tampoco el orden de los cambios entre particiones (los cambios de un mismo artículo mantienen su orden). Aquí las reservas son una lectura de PostgreSQL; un servicio de disponibilidad real podría guardarlas en el estado del propio consumidor. Redis no está replicado: un reinicio lo vaciaría, y las lecturas volverían a PostgreSQL hasta rellenar los recuentos; aquí ninguna prueba lo hace. La caja solo espera a la confirmación; la carrera entre dos cajas que venden la última unidad es otro problema (inventario en varios almacenes, en el Core Set 4).

## Cosas que probar

- Pon el Flink de la referencia en Ventana Fija (tumbling), 60 s, y ejecuta el día normal, y luego las rebajas.
- Vuelve a poner Kafka en 6 particiones y ejecuta las rebajas. Mira la cola del Stream y las lecturas obsoletas.
- Vuelve a dar a Flink 2 instancias con 16 particiones y mira qué límite se alcanza ahora.
