# Solución comentada

## Adónde va el tiempo

Cada resumen le cuesta a un ejecutor 0,3 s de construcción más los 200 ms que tarda la tarjeta Batch en arrancar la tarea: 0,5 segundos de ejecutor, o 15 000 para toda la mañana. Esa parte es tuya: más ejecutores la terminan antes. Con 48 ejecutores tarda algo más de 310 s, más o menos la mitad de la ventana de 600 s.

Enviar es otro tipo de trabajo. El proveedor tarda unos 150 ms de mediana y hasta 1 s en su cola, y quien hace la llamada se queda parado hasta que responde. Si la llamada la hace la tarea, el ejecutor espera, y esa espera la fija el proveedor, no tú. Una mañana lenta, la espera crece, y la cargan las 30 000 tareas.

Así que la pregunta no es lo rápido que puedes construir, sino quién hace la espera.

## El diseño de referencia

Un Scheduler cron lanza el trabajo a las 6:50 en una tarjeta Batch Apache Spark on Amazon EMR con 12 instancias, 48 ejecutores. Cada tarea lee las notificaciones del usuario de PostgreSQL, construye el resumen y lo publica en una cola RabbitMQ: el ejecutor queda libre en cuanto la cola acepta el mensaje. 3 Workers Celery con concurrencia 16 y un tiempo de servicio de 10 ms, 48 huecos en total, sacan los resúmenes de la cola y llaman al proveedor de correo. Cuesta unos 2660 $ al mes: 2100 $ de la tarjeta Batch, 260 $ de PostgreSQL, 210 $ de los Workers, 70 $ de la cola y 20 $ del Scheduler.

«Una mañana normal» dura 700 s. El último resumen se envía unos 320 s después de que empiece el trabajo, más o menos la mitad del plazo, sin errores y sin perder nada. Los Workers están ocupados en torno a un 20 %.

«El proveedor de correo va lento esta mañana» añade 300 ms a cada llamada que responde el proveedor. Los constructores no lo notan: nunca esperan al proveedor. La espera la hacen los Workers, ahora ocupados en torno a un 47 %, y siguen el ritmo de los unos 95 resúmenes por segundo que les pasan los constructores. El último resumen sale unos 329 s después del inicio.

Las propiedades que cambian respecto a sus valores por defecto, y por qué:
- **12 instancias de Batch** (4 por defecto). Construir son 15 000 segundos de ejecutor. Con las 4 instancias por defecto, 16 ejecutores, el trabajo ni siquiera termina dentro de los 700 s de la prueba. Con 8 instancias termina en unos 481 s: dentro de los 600 s, pero con poco margen. Con 12 queda como margen la mitad de la ventana.
- **Concurrencia 16 y 3 instancias de Worker**. Un remitente pasa casi todo su tiempo esperando al proveedor, así que los huecos son baratos: en este modelo de precios, una concurrencia de hasta 8 veces la de por defecto no cuesta nada más. 48 huecos siguen el ritmo de los constructores aunque cada llamada tarde 300 ms más, y quedan muy lejos de las 200 llamadas por segundo del proveedor.
- **Tiempo de servicio del Worker 10 ms** (100 ms por defecto). Pasarle un resumen terminado al proveedor es poco trabajo; el valor por defecto haría que cada envío pareciera diez veces más pesado de lo que es.

Este problema tiene reto de coste: existe un diseño que supera las dos pruebas por cerca del 65 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual usa la misma tarjeta Batch de 12 instancias, pero cada tarea envía su propio resumen: construye, llama al proveedor y termina. Cuesta unos 2380 $ al mes, algo menos que la referencia, porque no tiene cola ni Workers. En «Una mañana normal» pasa: el último resumen sale unos 452 s después del inicio. Cada tarea ocupa ahora su ejecutor unos 0,72 s en vez de 0,5 s, porque el ejecutor espera al proveedor.

En la mañana lenta, cada tarea espera unos 300 ms más, unos 1,02 s en total. 30 000 tareas en 48 ejecutores necesitan ahora unos 640 s, y el trabajo no llega a las 7:00. La tarjeta Batch está ocupada en torno a un 91 %, casi todo esperando.

Añadir instancias lo devolvería por debajo del plazo, pero cada instancia Batch cuesta 175 $ al mes por esperar al servidor de otro. La idea es esta: da a cada tipo de trabajo el hueco que le corresponde. Los ejecutores caros construyen; los huecos baratos de Worker esperan al proveedor; una cola entre ambos hace que un proveedor lento solo frene el envío, y el envío tiene margen de sobra.

## Lo que el simulador deja fuera

Un trabajo de resúmenes real lee las notificaciones en bloque, una partición de usuarios por tarea, y un proveedor de correo suele ofrecer un envío por lotes que acepta muchos mensajes en una llamada. Aquí cada tarea es un resumen y cada envío es una llamada. No se simulan los rebotes, las bajas, las zonas horarias (la mayoría de las apps envían a las 7:00 hora local, por oleadas) ni las colas internas del proveedor. Un clúster Batch real también se suele arrancar para el trabajo y apagar al terminar; este modelo de precios cobra sus instancias el mes entero.

## Para probar

- Quita la cola de la referencia para que los constructores envíen sus propios resúmenes, y ejecuta las dos pruebas. Compara los tiempos de fin.
- Baja la concurrencia de los Workers a 8 (24 huecos) y ejecuta la mañana lenta. ¿Quién pasa a ser el cuello de botella?
- Pon la tarjeta Batch en 8 instancias. ¿A qué distancia del plazo termina el trabajo cada mañana?
