# Editorial

## Adónde va la carga

En el pico llegan 2400 consultas de precio por segundo y unos 100 eventos de demanda. Las consultas son la carga, y hacen muy pocas preguntas distintas: hay 3000 zonas, y el multiplicador de una zona solo necesita cambiar cada pocos segundos. Calcularlo de nuevo para cada pasajero repite el mismo recuento miles de veces.

En SQL ese recuento cuesta unos 20 ms. 2400 consultas por segundo a 20 ms mantienen ocupadas unas 48 conexiones de media; una tarjeta PostgreSQL tiene 100. Cuando termina un concierto, llega el triple de consultas, y necesitan más conexiones de las que tiene una tarjeta.

Contar donde llegan los eventos le da la vuelta a esto. Unos 100 eventos por segundo alimentan un recuento de un minuto por zona, renovado cada 10 segundos, y cada consulta de precio se convierte en una lectura de caché de un número ya calculado.

## El diseño de referencia

Un AWS ALB envía el tráfico a 2 Go App Servers. Una consulta de precio lee el multiplicador de la zona de una Dragonfly Cache usada como almacén. Un evento de demanda se publica en un Apache Kafka Stream; un Apache Flink Stream Processor (2 instancias) lo consume con una ventana deslizante de 60 s y un desplazamiento de 10 s, un watermark de 5 s y un retraso permitido de 60 s, y escribe el resultado de cada zona en la Dragonfly Cache. Cuesta unos 482 $ al mes: 153 $ Kafka, 140 $ Flink, 140 $ los App Servers, 25 $ el ALB y 24 $ Dragonfly.

En "Un viernes por la tarde normal" la p95 es de unos 23,6 ms, sin errores y sin eventos perdidos. Flink está ocupado en torno a un 2 %, aunque una ventana deslizante hace seis veces el trabajo por evento (60 s ÷ 10 s): 100 eventos por segundo es muy poco para él.

"La red móvil del estadio está saturada" envía diez veces los eventos de móviles con poca cobertura. Menos del 0,1 % de los eventos con ventana llegan tarde. La p95 sube a unos 5,2 s, porque los eventos, medidos hasta el resultado de su ventana, son ahora una parte mayor del tráfico; la prueba permite 30 s.

"Termina un concierto: el triple de consultas de precio" triplica el tráfico a partir del segundo 20, durante 30 s, y hace más calientes las zonas populares (Zipf 1,4). Cada consulta sigue siendo una lectura de caché: la p95 se queda en unos 23,6 ms, sin errores, y los App Servers están ocupados en torno a un 28 %.

Props cambiadas respecto a sus valores por defecto:
- **Ventana: deslizante** (por defecto ninguna). Un recuento de un minuto, renovado cada 10 s (la longitud de ventana y el desplazamiento por defecto), mantiene el precio dentro de los 10 segundos que permite el enunciado. Una ventana fija de 60 s actualiza el precio una vez por minuto, y sus resultados llegan hasta 65 s después de un evento: en la prueba de poca cobertura la p95 de ese diseño es de unos 30,05 s, justo por encima del límite.
- **Retraso permitido: 60 s** (por defecto 0). Coincide con el retraso p99 de 60 s de los móviles con poca cobertura. Con 0, entre el 3 % y el 10 % de los eventos con ventana llegan tarde incluso en una tarde normal, porque el retraso mediano de esos móviles, 8 s, supera el watermark de 5 s. Con 20 s, la prueba de poca cobertura deja entre un 1 % y un 3 % de eventos tardíos, por encima del límite.
- **Dragonfly en vez de Redis.** Cuando termina un desplazamiento, se escriben a la vez los resultados de todas las zonas. Redis atiende un comando a la vez y descarta de su cola parte de cada ráfaga: el diseño sigue pasando, con en torno a un 0,001 % de errores, pero descarta miles de escrituras en cada prueba. Dragonfly es multihilo, al mismo precio, y aguanta las ráfagas sin descartes.

Para el reto de coste, un diseño de prueba cuesta unos 186 $, el 38 % de la referencia. Mantiene la misma forma y la misma ventana con 1 App Server, una Dragonfly Cache de 0,5 GB, una sola instancia de Flink y Amazon Kinesis con 1 shard en vez de Kafka: unos 100 eventos por segundo necesitan muy poco, y Kinesis cobra por shard. La referencia mantiene Kafka y dos de cada para tener margen y poder perder una instancia.

## Por qué falla el primer intento

Un primer intento habitual lo guarda todo en PostgreSQL: el mismo ALB y los mismos App Servers, un trabajo de Flink sin ventana que copia cada evento en la base de datos, y consultas de precio que cuentan el último minuto de la zona en SQL. Cuesta unos 718 $ y supera las dos pruebas visibles: en una tarde normal la p95 es de unos 73 ms, y la base de datos está ocupada en torno a un 62 %.

Cuando termina el concierto, el triple de consultas pasa cada una unos 20 ms en la misma base de datos. La base de datos está ocupada en torno a un 80 % durante la prueba y llena durante el pico, los App Servers la esperan hasta quedarse sin huecos (ocupados en torno a un 81 %), y falla en torno al 34,7 % de todas las peticiones, con una p95 de unos 322 ms.

Añadir una réplica de lectura y 4 App Servers supera la prueba, pero cuesta unos 1118 $, por encima del presupuesto. Y cada una de esas lecturas sigue recalculando un número que cambia cada pocos segundos.

La idea es esta: cuando mucha gente lee un valor que cambian unos pocos eventos, calcúlalo una vez por cambio, donde llegan los eventos, y sirve el resultado como una lectura simple. Una ventana le da forma al recuento (el último minuto, renovado cada 10 s) y el retraso permitido decide cuánto espera a los móviles lentos.

## Lo que el simulador deja fuera

El multiplicador en sí, una función de la demanda y de los conductores libres, no se calcula: el simulador cuenta eventos por zona y mide las escrituras. Los sistemas reales también suavizan el multiplicador entre zonas vecinas y en el tiempo, para que no salte. La actualización de un evento tardío se escribe con el siguiente resultado y no se mide ni se cobra por separado. El recuento en SQL es un tiempo fijo por consulta; uno real crece con el tráfico de la zona. Pasajeros y conductores son aquí solo peticiones: el emparejamiento y la reserva están en Viajes compartidos.

## Cosas que probar

- Pon la ventana en fija y ejecuta "La red móvil del estadio está saturada". Compara la p95.
- Pon el retraso permitido a 0 y ejecuta "Un viernes por la tarde normal".
- Cambia la caché a Redis y mira sus descartes en cada prueba.
