# Solución comentada

## Adónde va la carga

200 viajes por segundo es poco trabajo para el servicio de viajes y para Kafka. Cada viaje le cuesta al procesador dos escrituras, el saldo en PostgreSQL y la fila en el libro, unos 60 ms en total, y un hueco espera a las dos. Así que un hueco mueve unos 15 viajes por segundo: 200 viajes necesitan unos 14 huecos ocupados, y los 400 del viernes por la noche unos 27, más la cola que deja cada caída. Las particiones del Stream tienen que estar a la altura de los huecos, porque una partición entrega un viaje a la vez.

La caída es la verdadera pregunta. El procesador guarda su posición en el stream en cada checkpoint. Cuando lo matan, se reinicia desde el último y procesa otra vez cada viaje posterior. El libro tiene dedup: una segunda fila con el mismo id de viaje se descarta. El saldo no: el procesador suma las ganancias del viaje al saldo del conductor, y sumar otra vez vuelve a sumar. Así que después de una caída el libro está bien y los saldos están inflados, y los dos dejan de cuadrar. Exactamente una vez es una propiedad del efecto entero, no de una tabla: cada destino en el que escribe el procesador tiene que convertir un registro repetido en algo sin efecto. Para un total acumulado, eso significa guardar los ids de viaje ya aplicados y actualizar el saldo solo para uno nuevo, en la misma transacción.

Un consumidor caído además retiene sus particiones. El stream espera su tiempo de sesión (45 s por defecto) antes de dárselas al procesador reiniciado, y los viajes que hay en ellas también esperan.

## El diseño de referencia

Un AWS ALB envía los eventos de viaje a 2 servidores de aplicación Go, que los publican en un Stream Apache Kafka con 48 particiones y un Tiempo de sesión de 10 s. Un Procesador de streams Apache Flink con 12 instancias (48 huecos) y un Intervalo de checkpoint de 10 s escribe cada viaje en los saldos de PostgreSQL y en el libro Apache Iceberg, los dos con "Escrituras idempotentes (dedup)" activadas. Cuesta unos 1465 $ al mes: 25 $ del ALB, 140 $ de los servidores de aplicación, 153 $ de Kafka, 840 $ de Flink, 260 $ de PostgreSQL y 47 $ de los 2 TB del libro.

En una tarde normal el p95 del fin del viaje a las dos escrituras es de unos 0,15 s, y el procesador está ocupado en torno al 29 %.

"El procesador de ganancias se cae" tira el procesador a los 50 s durante 10 s, en una ejecución de 120 s. Los viajes esperan en Kafka y no se pierde ninguno. Al reiniciarse, el procesador vuelve a procesar los viajes posteriores a su último checkpoint, y los dos destinos descartan las repeticiones: ningún viaje cuenta dos veces. El p95 sube a unos 5,9 s mientras se vacía la cola.

"Viernes por la noche" duplica los viajes de los 20 s a los 70 s y tira el procesador dos veces, a los 35 s y a los 55 s, durante 5 s cada vez. Cada reinicio repite en los dos destinos, y los dos ignoran las repeticiones. El p95 llega a unos 6,0 s, frente a un límite de 30 s.

El Tiempo de sesión de 10 s es el otro cambio respecto a los valores por defecto. Con los 45 s por defecto, las particiones del procesador muerto siguen bloqueadas mucho después de que vuelva: la caída sola sigue pasando, con un p95 de unos 6,3 s, pero las dos caídas del viernes en plena hora punta llevan el p95 a unos 34,5 s (veredicto "SLO incumplido"). El checkpoint de 10 s no cambia los duplicados (el dedup los deja en cero con cualquier intervalo); limita cuánto trabajo rehace cada reinicio.

Para el reto de coste, la búsqueda encontró un diseño a un 57 % del coste de la referencia (835 $): un servidor de aplicación, 5 instancias de Flink (20 huecos) y Amazon Aurora PostgreSQL, con los mismos ajustes del stream y los dos destinos idempotentes. El objetivo es el 60 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual tiene las mismas tarjetas y la misma capacidad, el checkpoint de 10 s y el tiempo de sesión de 10 s. Confía en el equipo del libro: el libro tiene dedup, así que "el destino es idempotente". La actualización del saldo se queda en una suma simple. Cuesta los mismos 1465 $ y pasa "Una tarde normal": sin caídas no se repite nada.

Cuando el procesador se cae, repite los viajes posteriores a su último checkpoint. El libro los descarta; los saldos los vuelven a sumar: unos 1981 viajes contados dos veces (veredicto "Solicitudes perdidas"; el límite es 0), cada uno un conductor al que se le paga un viaje dos veces. El viernes por la noche, dos caídas en plena hora punta repiten unos 4969.

Hacer checkpoints más a menudo no lo arregla. Con un checkpoint cada segundo la caída sigue contando dos veces unos 238 viajes, y el viernes por la noche unos 820. El intervalo decide a cuántos conductores se les paga de más, nunca si se les paga de más.

La idea es esta: un procesador de streams con checkpoints entrega cada registro al menos una vez a cada uno de sus destinos, y después de una caída algunos registros más de una vez. Exactamente una vez es el efecto de punta a punta, así que solo se cumple cuando cada destino aplica una repetición sin efecto: un upsert con el id del registro como clave donde el destino es una tabla de filas, y un registro de los ids aplicados donde el destino es un total acumulado. Un destino idempotente al lado de otro que no lo es sigue pagando dos veces.

## Lo que el simulador deja fuera

El simulador cuenta un registro repetido como duplicado salvo que todos los almacenes de datos en los que escribe el procesador tengan dedup; no modela un saldo que está bien en una tabla y mal en la otra, ni la conciliación que encontraría la diferencia. Los destinos transaccionales de exactamente una vez no se simulan: el commit en dos fases de Flink con el destino Iceberg y con una base de datos transaccional sería otra manera de llegar al mismo efecto, a cambio de resultados que aparecen solo en cada checkpoint. El dedup es gratis aquí; una tabla real de ids de viaje aplicados cuesta una escritura y una búsqueda en un índice por viaje, y hay que limpiarla pasados unos días. La recuperación en sí (restaurar el estado, rebobinar el stream) no lleva tiempo, y los reintentos del propio servicio de viajes no se modelan.

## Para probar

- Apaga el dedup de los saldos en la referencia y ejecuta la caída con un Intervalo de checkpoint de 1 s, 10 s y 60 s: los duplicados bajan con el intervalo pero nunca llegan a cero.
- Vuelve a poner el Tiempo de sesión de la referencia en 45 s y ejecuta "Viernes por la noche": los duplicados siguen en cero, pero el p95 sube a unos 34,5 s.
- Construye el diseño del reto (5 instancias de Flink, un servidor de aplicación, Aurora) y ejecuta "Viernes por la noche" para ver el poco margen que tiene.
