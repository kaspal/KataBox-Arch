# Solución comentada

## Adónde va el tiempo

Un join en ventanas de tiempo de evento tiene que elegir cuánto espera al otro lado. Emite los resultados de una ventana cuando se cierra, en su final más la marca de agua, así que la duración de la ventana y la marca de agua retrasan cada pedido. Lo que llega después de eso, y después del retraso permitido, se queda fuera del join.

Los pedidos y los pagos con tarjeta llegan a los pocos segundos de la hora de su pedido, así que cualquier ventana los recoge. Los pagos con billetera llegan unos 20 s tarde en la mediana y hasta 180 s en el p99. Con una ventana de 5 s y una marca de agua de 5 s, un pago tiene entre 5 s y 10 s para llegar: casi todos los pagos con billetera se quedan fuera. Mientras las billeteras son el 0,3 % de los eventos eso queda por debajo del límite del 1 %. Durante la promoción, 30 veces los pagos con billetera los convierten en un 8 % de los eventos, y la mayoría son tardíos.

Hay dos maneras de esperar más, y cuestan cosas distintas. Una ventana (o una marca de agua) más larga retiene todos los resultados: una ventana de 180 s pondría cada pedido pagado más de 3 minutos por detrás, muy lejos del objetivo de 45 s, y guarda 180 s de pedidos en el estado. El retraso permitido mantiene abiertos a actualizaciones los resultados de una ventana cerrada: el pedido se emite a tiempo, y un pago tardío lo actualiza cuando llega. Solo esperan los eventos tardíos.

El estado es el otro límite. Una ventana guarda los pedidos hechos en ella: 2500 por segundo × 10 s = 25 000 pedidos abiertos × 32 KB ≈ 0,76 GB, muy por debajo de 8 instancias × 8 GB. Una ventana de 600 s guardaría 1,5 millones de pedidos, unos 46 GB, y se volcaría a disco, lo que hace cada evento 4 veces más lento.

## El diseño de referencia

Un AWS ALB envía los eventos a 2 servidores de aplicación Go, que los publican en un Stream Apache Kafka con 32 particiones. Un Procesador de streams Apache Flink con 8 instancias (32 huecos, uno por partición) los une con Ventana `tumbling`, Duración de la ventana 10 s, Retraso de la marca de agua 5 s, Retraso permitido 300 s y Estado por clave 32 KB, con la Memoria por defecto de 8 GB. Cuesta unos 878 $ al mes: 25 $ del ALB, 140 $ de los servidores de aplicación, 153 $ de Kafka y 560 $ de Flink.

En una tarde normal el p95 del evento al resultado del join es de unos 14,2 s (hasta 10 s esperando a que acabe la ventana, más los 5 s de la marca de agua), y el procesador está ocupado en torno al 20 %. El retraso permitido de 300 s es más que el p99 de 180 s de la billetera, así que casi nada es tardío.

"Una promoción de la billetera" multiplica por 30 los pagos con billetera. Siguen llegando tarde para sus ventanas, pero cada uno actualiza su pedido cuando llega: la tasa de tardíos es de un 0,007 %, frente a un límite del 1 %, y el p95 se queda en unos 14,2 s.

"Una venta flash" envía 3 veces los eventos, 15 000 por segundo, de los 20 s a los 60 s. 32 huecos a unos 800 eventos por segundo cada uno aceptan hasta unos 25 600: el procesador está ocupado en torno al 37 % en el pico, y el p95 no se mueve.

Para el reto de coste, la búsqueda encontró un diseño a un 68 % del coste de la referencia (598 $): los mismos ajustes con 4 instancias de Flink (16 huecos). El objetivo es el 70 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual tiene las mismas tarjetas y la misma capacidad, pero una ventana pequeña: Ventana `tumbling` con una Duración de la ventana de 5 s y sin retraso permitido ("los pagos llegan en segundos"). Cuesta los mismos 878 $ y pasa "Una tarde normal": los resultados son incluso más rápidos, un p95 de unos 9,5 s, y un 0,47 % de los eventos son tardíos, por debajo del límite del 1 %. Nada muestra que casi todos los pagos con billetera se están enviando a revisión manual.

Durante la promoción de la billetera, los pagos con billetera son 30 veces más, y la tasa de tardíos salta a un 6,1 %, seis veces el límite (veredicto "SLO incumplido"): miles de pedidos pagados marcados como sin pagar, y una cola de revisión que no da abasto. La venta flash no lo rompe: el problema no es la capacidad sino cuánto espera el join.

La idea es esta: en un join en streaming, el lado lento decide cuánto esperas, y la herramienta correcta es la que hace esperar solo a los eventos lentos. Lee la distribución de retrasos de cada stream, cubre la cola del lado lento con el retraso permitido, mantén la ventana corta para la frescura, y comprueba que el estado de la ventana cabe en memoria.

## Lo que el simulador deja fuera

El simulador no empareja los registros: decide para cada evento si su ventana seguía abierta, así que "tardío" aquí significa "se quedó fuera del join". El retraso permitido no cuesta memoria aquí, mientras que un procesador real guarda el estado de una ventana hasta que acaba su retraso permitido; con 300 s de retraso permitido un trabajo real guardaría más estado que la ventana sola, y conviene comprobarlo frente a la memoria. Un join real también sería más a menudo un interval join (un pedido unido con los pagos de unos minutos alrededor) que una ventana tumbling. Los retrasos salen de una distribución fija; una caída de un proveedor que retiene todas las confirmaciones durante minutos no se modela. La cola de revisión manual no se simula: es adonde van los eventos tardíos.

## Para probar

- Dale al primer intento un Retraso permitido de 300 s y vuelve a ejecutar la promoción: la ventana pequeña deja de enviar los pagos con billetera a revisión.
- Construye el diseño del reto (4 instancias de Flink) y ejecuta la venta flash: compara lo ocupado que está el procesador con el 37 % de la referencia.
- Calcula el estado de una ventana de 600 s (1,5 millones de pedidos × 32 KB) y compáralo con Memoria × Instancias.
