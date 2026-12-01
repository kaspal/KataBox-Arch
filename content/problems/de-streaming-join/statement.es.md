# Join en streaming (pedidos × pagos)

## El producto

Llevas el pipeline de pedidos de un marketplace en línea. Un pedido no se puede empaquetar hasta que está pagado, así que los equipos del almacén trabajan con un stream de pedidos pagados. Lo alimentan dos streams: los pedidos, desde la tienda, y las confirmaciones de pago, desde los proveedores de pago. Un procesador de streams (Apache Flink) los une por id de pedido en ventanas de tiempo de evento: una ventana junta los pedidos hechos en ella y sus pagos, y cuando la ventana se cierra emite cada pedido con su pago. Un pedido cuyo pago llega después de que se cierre su ventana, y después del retraso permitido que haya, se queda fuera del join: se envía a la cola de revisión manual como "sin pagar", y una persona tiene que comprobarlo a mano.

La mayoría de los pagos son con tarjeta, confirmados en un segundo o dos. Una parte pequeña se paga con una billetera digital, cuyas confirmaciones llegan mucho más tarde: a menudo decenas de segundos, a veces minutos. Marketing está preparando una promoción de la billetera.

El almacén necesita un pedido pagado en 45 s como mucho desde el pedido. La revisión manual puede llevarse como mucho el 1 % de los registros.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 5000 eventos/s (pedidos y pagos) |
| Tiempo p95 de un evento al resultado del join | 45 s o menos |
| Registros que se quedan fuera del join (tardíos) | 1 % o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Eventos perdidos | ninguno |
| Presupuesto | 1200 $ al mes |

## El tráfico

Cada evento puede pasar por un balanceador de carga, llega a tus servidores de aplicación, entra en un Stream y lo une un Procesador de streams. Se mide hasta que el join emite su resultado. Cada evento lleva la hora de su pedido (su tiempo de evento), y te llega algo después (su retraso).

- **Se hace un pedido** (50 %): retraso de unos 0,1 s en la mediana, 1 s en el p99.
- **Se confirma un pago con tarjeta** (49,7 %): retraso de unos 0,8 s en la mediana, 6 s en el p99.
- **Se confirma un pago con billetera** (0,3 %): retraso de unos 20 s en la mediana, 180 s en el p99.

Cómo se comporta el Procesador de streams aquí:

- Pon la **Ventana** en `tumbling`. Un evento entra en la ventana de su tiempo de evento. Los resultados de la ventana se emiten cuando se cierra: su final más el **Retraso de la marca de agua** (5 s por defecto). Deja la marca de agua en 5 s.
- Un evento que llega después de que su ventana se cerrara todavía actualiza el join si está dentro del **Retraso permitido** (0 s por defecto); si no, es tardío: se queda fuera del join.
- El join guarda cada pedido abierto en su estado: unos **32 KB por pedido** (el pedido con sus artículos y sus eventos de pago). Pon el **Estado por clave** en 32 KB. Cuando el estado de una ventana (pedidos en ella × 32 KB) es mayor que **Memoria** × **Instancias**, el procesador lo vuelca a disco, y cada evento tarda 4 veces más.
- Un hueco procesa unos 800 eventos por segundo aquí, y un Stream entrega un evento por partición a la vez, así que las **Particiones** del Stream limitan los huecos que pueden trabajar.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico de arriba, en el pico.

Hay dos pruebas más ocultas, y solo ves sus nombres: **Una promoción de la billetera: 30 veces los pagos con billetera** y **Una venta flash: 3 veces los pedidos y los pagos durante 40 s**. Tu diseño tiene que pasar las tres.
