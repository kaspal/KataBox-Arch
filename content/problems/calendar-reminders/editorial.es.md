# Solución comentada

## Adónde va la carga

En un minuto tranquilo salen 1000 recordatorios por segundo. Cada uno ocupa un hueco de Worker durante los 5 ms de preparación más la respuesta del proveedor de push: unos 64 ms en total, como muestra la carga medida más abajo. Así que el trabajo constante mantiene ocupados unos 64 huecos. Es poco.

La hora en punto no lo es. «La hora en punto» lanza 15 veces el ritmo tranquilo durante 6 segundos, a partir del segundo 20 de una ejecución de 90 segundos: 90 000 recordatorios en 6 segundos, unos 84 000 más de los que un minuto tranquilo enviaría en ese tiempo. Nada puede enviarlos todos en esos 6 segundos, y nada tiene que hacerlo. Cada recordatorio tiene 30 s. El broker guarda la ráfaga; la pregunta es lo rápido que la vacían los Workers.

Ese ritmo tiene dos límites. Por abajo, la ventana: el grupo tiene que vaciar la cola antes de que sus recordatorios más antiguos lleven 30 s de retraso. Por arriba, el proveedor: acepta 6000 llamadas por segundo, y un grupo que envía más deprisa recibe rechazos.

## El diseño de referencia

El reloj de recordatorios (un Scheduler cron) publica en una RabbitMQ Queue con sus valores por defecto. Una sola tarjeta de Celery Worker, Push senders, la consume: 10 instancias con una concurrencia de 32 (subida desde 8, porque un envío pasa casi todo el tiempo esperando al proveedor) y un tiempo de servicio de 5 ms. Son 320 huecos. A unos 64 ms por envío, entregan unos 5000 recordatorios por segundo, por debajo de los 6000 del proveedor.

Cuesta unos 790 $ al mes: 700 $ los envíos, 70 $ RabbitMQ y 20 $ el cron. En un minuto tranquilo los envíos están ocupados alrededor de un 20 % y el tiempo de entrega p95 es de unos 175 ms.

En punto, la cola crece durante 6 segundos y luego los envíos la vacían a unos 4000 por segundo por encima de los 1000 constantes. El tiempo de entrega p95 es de unos 11,6 s, muy dentro de la ventana de 30 s, sin nada rechazado ni perdido. Los envíos están ocupados alrededor de un 40 % durante la ejecución: la mayor parte del tiempo esperan a la siguiente hora, y esa capacidad parada es lo que compra la ventana.

Para el reto de coste, un diseño de prueba con 5 instancias de envío cuesta 420 $, el 53 % de la referencia. Pasa, pero su p95 en punto es de unos 29,5 s, justo por debajo del límite: una hora un poco más cargada y se sale de la ventana.

## Por qué falla el primer intento

Un primer intento habitual es el mismo reloj y la misma cola, con una sola tarjeta de Celery Worker, Reminder job, dimensionada para el minuto tranquilo: 3 instancias con una concurrencia de 32, 96 huecos. Cuesta unos 300 $, y en un minuto tranquilo está ocupada alrededor de un 68 %, con el mismo p95 de unos 175 ms.

En punto solo puede enviar unos 1500 recordatorios por segundo, 500 por encima de la carga constante. Los 84 000 recordatorios de más tardan minutos en salir, y los que vencen después de la ráfaga esperan también detrás de ellos. El tiempo de entrega p95 es de unos 54,4 s, por encima del límite de 30 s. No se pierde nada: la cola guardó todos los recordatorios. Solo llegan tarde, y un recordatorio de reunión que llega tarde ha fallado.

Hacer el grupo mucho más grande tampoco es la respuesta. Con 20 instancias, los envíos superan con creces las 6000 llamadas por segundo mientras dura la cola. El proveedor rechaza el exceso, cada rechazo gasta un reintento, y 67 recordatorios se quedaron sin reintentos y se perdieron (además cuesta 1490 $, por encima del presupuesto). Con 30 instancias se perdieron 3586.

La idea: una ráfaga que sabes que va a llegar no necesita capacidad para su pico. Necesita una cola que la guarde y un ritmo de envío que quepa entre dos límites: lo bastante rápido para terminar dentro de la ventana de entrega, y lo bastante lento para quedarse por debajo del ritmo del proveedor.

## Lo que el simulador deja fuera

La prueba mete una sola hora en punto en una ejecución corta; un día real tiene una cada hora, y otras más pequeñas a y cuarto, a y media y a menos cuarto. Los proveedores de push reales tienen límites por dispositivo y por app, no solo uno por cuenta. Un servicio real de recordatorios suele leer los recordatorios de cada minuto un poco antes y repartirlos a lo largo del minuto, algo que esta ruta no modela. No se cobra el precio por llamada del proveedor de push.

## Para probar

- Pon Push senders en 5 instancias y ejecuta la hora en punto. Compara su p95 con el límite de 30 s.
- Pon Push senders en 20 instancias y mira los recordatorios perdidos y la factura.
- Pon el límite de reintentos de la cola en 10 con 20 instancias de envío, y mira si desaparecen las pérdidas y qué le pasa al p95.
