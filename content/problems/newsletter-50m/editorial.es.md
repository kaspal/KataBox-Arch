# Solución comentada

## Adónde va la carga

En un día normal llegan cada segundo 210 correos transaccionales y 490 de la newsletter, 700 en total. Todos terminan en una llamada al proveedor, y un emisor ocupa un hueco durante toda la llamada: unos 150 ms de mediana, con una cola de más de un segundo.

El límite del proveedor, 1500 llamadas por segundo, es el techo real de este sistema. 50 millones de correos a 1500 por segundo tardan más de nueve horas, y ningún diseño puede hacerlo más rápido. Así que en el envío semanal la cola siempre guarda una fila larga de correos de la newsletter, y la pregunta de diseño no es cómo vaciarla rápido. Es qué le pasa a un restablecimiento de contraseña cuando llega detrás de esa fila.

## El diseño de referencia

La Mail API (2 instancias Go detrás de un AWS ALB) y el trabajo de la newsletter (un Scheduler de Airflow que se dispara cada segundo) publican en la misma Queue de RabbitMQ, con priority activado. Los mensajes de la newsletter están marcados como masivos, así que la cola le da cada correo transaccional al siguiente emisor libre antes que cualquier correo de la newsletter que esté esperando, por mucho que lleve esperando.

Los emisores son 7 instancias Celery con una concurrencia de 64: 448 huecos, ocupados en torno al 54 % en un día normal, así que entregan como mucho unos 1300 correos por segundo. Eso queda por debajo de los 1500 del proveedor a propósito: el ritmo lo marcan los emisores, no el proveedor, y no se rechaza nada. La concurrencia sube desde los 8 por defecto porque un emisor pasa casi todo el tiempo esperando al proveedor.

El diseño cuesta unos 745 $ al mes: los emisores 490 $, la Mail API 140 $, RabbitMQ 70 $, el Load Balancer 25 $ y el trabajo 20 $. El p95 es de unos 786 ms, marcado por los correos transaccionales que esperan la cola lenta del proveedor.

«La newsletter semanal sale para 50 millones de lectores» triplica la newsletter durante 90 segundos: unos 1470 correos de la newsletter por segundo más 210 transaccionales, más de los 1300 que entregan los emisores. Los emisores están ocupados al 100 % y en la cola se forma un atasco de correos de la newsletter, como pasaría durante horas en la vida real. Los correos transaccionales se lo saltan: cada uno toma el siguiente hueco libre, a pocos milisegundos con 448 huecos rotando. El p95 se queda en unos 786 ms, no se pierde nada, y la newsletter sigue recibiendo todos los huecos que el correo transaccional no usa.

«Una ola de restablecimientos de contraseña durante el gran envío» suma el doble de correo transaccional encima, 420 por segundo. Eso sigue muy por debajo de los 1300 de los emisores, así que el p95 es de unos 802 ms.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño con una cola normal, FIFO (el primero en entrar es el primero en salir). Cuesta lo mismo y supera el día normal con el mismo p95 de unos 786 ms, porque en un día normal los emisores van al día y nada espera.

En el gran envío, cada correo transaccional se pone al final de la fila, detrás de los correos de la newsletter publicados antes que él. La fila crece durante toda la prueba, así que la espera crece también: el p95 llega a unos 25 s. En la ola de restablecimientos llega a unos 36 s. No falla nada y no se pierde nada, el proveedor nunca pasa de su límite, y aun así una persona que pidió restablecer su contraseña espera medio minuto.

El siguiente intento obvio es poner más emisores para vaciar la fila más rápido. No funciona. Con 12 instancias de emisores, los emisores pueden llamar a más de 1500 por segundo, así que el proveedor rechaza el exceso: los correos rechazados vuelven para reintentarse, se quedan sin reintentos y se pierden, 2374 en el gran envío, mientras el p95 sigue en unos 12,6 s. Con 20 instancias se pierden 10 893. Incluso con priority activado, 12 instancias pierden 2327 correos, porque ahora también se rechazan llamadas transaccionales. Bajo el límite de un proveedor, lo único que controlas es el orden.

## Lo que el simulador deja fuera

Los proveedores reales suelen ofrecer flujos o grupos de IP separados para el correo transaccional y el masivo, que hacen el mismo trabajo un nivel más abajo. No se modelan el ritmo por dominio de destino, los rebotes ni las bajas. La ejecución dura 90 segundos, no las nueve horas de un envío real, así que el atasco de aquí es una pequeña parte del real.

## Cosas para probar

- Separa el trabajo en dos colas: la Mail API publica en una con su propio grupo pequeño de emisores, y el trabajo de la newsletter en otra. Mantén los dos grupos juntos por debajo del límite del proveedor y compara el p95 con la cola con prioridad.
- Baja los emisores a 5 instancias y ejecuta la ola de restablecimientos. El correo transaccional sigue yendo primero, pero la newsletter recibe menos huecos.
- Desactiva priority y sube el max retries de la cola, con una dead-letter queue, en un grupo de 12 instancias. No se pierde nada, pero mira el p95.
