# Solución comentada

## Adónde va la carga
El día antes de la venta pagan 400 compradores por segundo. Cada pago ocupa uno de los 100 huecos de transacción de la base de datos durante unos 20 ms de mediana, así que PostgreSQL está ocupada alrededor de un 10 %. Cualquier diseño supera eso.

«Se abre la venta» es el día de verdad. El tráfico se multiplica por 50, hasta 20 000 compradores por segundo, durante los primeros 6 segundos: unas 120 000 personas. Con 100 huecos de unos 20 ms cada uno, la base de datos termina como mucho unos 5000 pagos por segundo en la mediana, y menos en la práctica, porque algunas transacciones tardan mucho más que la mediana. Así que durante 6 segundos llegan al menos 15 000 compradores por segundo que la base de datos no puede atender en ese segundo.

Nada del diseño cambia esa cifra. La única decisión es qué les pasa a esos compradores: ¿reciben un error o esperan su turno?

## El diseño de referencia
Un AWS ALB manda a los compradores a 2 Go App Servers, la puerta de entrada. Cada uno pone al comprador en una Queue RabbitMQ, la sala de espera, y responde enseguida. Los Admission Workers Celery, 3 instancias con 32 huecos cada una, sacan compradores del principio de la Queue y hacen su pago en PostgreSQL. El tiempo del comprador corre hasta que ese pago queda confirmado.

Cuesta unos 705 $ al mes: 260 $ PostgreSQL, 210 $ los workers, 140 $ los App Servers, 70 $ RabbitMQ y 25 $ el ALB. Tres propiedades cambian respecto a sus valores por defecto, y cada una es la lección:
- **96 huecos de admisión: 3 instancias × concurrencia 32.** Son menos que los 100 huecos de transacción de la base de datos, así que los workers nunca le piden a la base de datos más pagos de los que puede ejecutar a la vez. Dentro de la base de datos no se acumula nada, y no se rechaza nada. Mientras la fila es larga, todos los huecos están ocupados, así que la fila avanza más o menos tan rápido como permite la base de datos.
- **Max depth de 500 000.** Con los 100 000 por defecto la fila se desborda durante la avalancha: la Queue rechaza compradores y falla alrededor del 2,5 % de las peticiones. 500 000 deja sitio de sobra para todos los que llegan en los primeros segundos.
- **Tiempo de servicio de 5 ms,** el trabajo de admisión que da el enunciado.

El día antes de la venta, el p95 hasta un pago terminado es de unos 80,6 ms. Cuando se abre la venta, nadie ve un error y no se pierde a nadie; el p95 hasta un pago terminado es de unos 34,5 s, frente al objetivo de 60 s. De media en los 90 segundos de la prueba, los workers están ocupados alrededor de un 61 % y la base de datos alrededor de un 44 %: ocupados durante la avalancha y el vaciado de la fila, y mucho menos antes y después.

Esta no es la misma cola que una cola de pagos que responde al comprador enseguida y cobra después. Aquí lo que espera es el propio pago del comprador, y la espera se evalúa. La sala de espera mantiene el trabajo en orden: la base de datos trabaja al ritmo que puede, y los compradores a los que aún no puede atender tienen un puesto en la fila en vez de una petición fallida.

Para el reto de coste, la búsqueda no encontró nada por debajo del 80 % del coste de la referencia: el mejor diseño que demostró se quedó en el 80 %, justo por encima del objetivo.

## Por qué falla el primer intento
Un primer intento habitual es un AWS ALB delante de 4 Go App Servers que hacen ellos mismos cada pago en PostgreSQL. Cuesta unos 565 $ al mes y supera «El día antes de la venta» con un p95 de unos 74,5 ms.

«Se abre la venta» lo rompe. Cada App Server ocupa un hueco durante todo el pago del comprador, y 20 000 compradores por segundo necesitan muchos más huecos de los que tienen 4 App Servers. Se llenan y descartan peticiones, y falla alrededor del 61,4 % de las peticiones, con un p95 de unos 608 ms. Esos compradores no recibieron un pago más lento. Recibieron una página de error, en los primeros segundos de una venta que llevaban tiempo esperando.

Más App Servers no lo arreglan. Con 16, sigue fallando alrededor del 62,6 % de las peticiones: ahora la multitud llega a la base de datos, que puede ejecutar 100 pagos a la vez, y lo que se desborda es su cola. Ese diseño además cuesta unos 1405 $ al mes, por encima del presupuesto.

El tamaño del grupo de admisión corta en los dos sentidos:
- **Demasiado pocos.** Los workers Celery por defecto, 2 instancias con 8 huecos cada una, dejan pasar muchos menos compradores por segundo de los que podría aceptar la base de datos. Nadie recibe un error, pero la fila se vacía tan despacio que el p95 de la espera pasa del minuto.
- **Demasiados.** 10 instancias con 64 huecos cada una vuelven a mandar la multitud a la base de datos, solo que un paso más tarde. La base de datos rechaza los pagos que no puede ejecutar ni encolar, los workers reintentan, y tras 3 intentos fallidos se descarta al comprador: se pierden unos 38 883 compradores. Además cuesta unos 1195 $ al mes.

La idea: cuando la demanda está muy por encima de lo que aguanta un sistema, una sala de espera convierte una estampida en una fila ordenada. Pon en cola a todos enseguida y luego déjalos pasar a un ritmo justo por debajo de lo que aguanta el cuello de botella: lo bastante rápido para que la fila avance, lo bastante despacio para que el cuello de botella nunca rechace.

## Lo que el simulador deja fuera
Las salas de espera reales reparten tokens firmados, mantienen la página del comprador consultando su puesto en la fila, bloquean bots y dejan de admitir cuando se acaba el stock; aquí todos los compradores llegan a pagar, y solo se modela el orden de la fila. Aquí la admisión la marca el número de huecos de los workers. Los sistemas reales a menudo la marcan con un ritmo fijo, y lo ajustan durante la venta.

## Para probar
- Baja el max depth de la Queue a los 100 000 por defecto y ejecuta «Se abre la venta». Cuenta los compradores rechazados.
- Sube los Admission Workers a 10 instancias con 64 huecos cada una y vuelve a ejecutarla. ¿De dónde salen los compradores perdidos?
- Bájalos a 2 instancias y mira el p95 de la espera.
