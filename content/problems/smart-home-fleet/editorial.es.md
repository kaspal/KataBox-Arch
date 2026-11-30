# Solución comentada

## Adónde va la carga

Esta plataforma comparte tres cargas, y cada una se rompe a su manera.

Las conexiones. 3 000 000 de dispositivos mantienen cada uno una conexión MQTT. Una instancia de EMQX mantiene hasta 1 000 000, así que tres bastarían en una tarde tranquila, pero una tarjeta de broker puede reiniciarse, y entonces todos los dispositivos que tenía caen en el mismo momento y quieren volver a entrar. Las tarjetas que quedan deben tener sitio para ellos, y los dejan entrar a 10 000 conexiones nuevas por segundo por instancia.

Las lecturas. 5400 por segundo, cada una una escritura pequeña en una base de datos de series temporales. Un servicio de ingesta en Go con sus 2 instancias por defecto está ocupado en torno al 32 %, y un nodo de InfluxDB en torno al 3 %. Son trabajo constante, no la lección.

Las órdenes. 600 por segundo. Cada una se registra, se envía a su dispositivo y se marca como entregada cuando el dispositivo acusa recibo. Quien la envía ocupa un hueco hasta que vuelve el acuse de recibo: unos 120 ms de mediana por una red doméstica, hasta unos 800 ms, y mucho más cuando las redes domésticas se vuelven lentas.

## El diseño de referencia

Los dispositivos se conectan a 5 tarjetas de broker EMQX de 1 instancia cada una, con el Reconnect jitter del cliente Devices en 30 s. Las lecturas van a un servicio de ingesta en Go (2 instancias) y a InfluxDB. La app del móvil llega a un AWS ALB y a la Command API (Go, 2 instancias), que registra la orden en PostgreSQL, la publica en una Queue RabbitMQ y responde. Los despachadores Celery (4 instancias, concurrencia 64) toman cada orden de la cola, la envían al dispositivo, esperan el acuse de recibo y la marcan como entregada en PostgreSQL.

Cuesta unos 1449 $ al mes: 350 $ por las cinco tarjetas de broker, 280 $ por los despachadores, 260 $ por PostgreSQL, 184 $ por InfluxDB, 140 $ cada uno por el servicio de ingesta y la Command API, 70 $ por RabbitMQ y 25 $ por el ALB. «Una tarde normal» pasa con un p95 de unos 254,2 ms y sin errores. El p95 es el tiempo de una orden hasta que queda marcada como entregada: la cola, el trabajo propio del despachador y el acuse de recibo del dispositivo.

Por qué estas propiedades:

- **5 tarjetas de broker de 1 instancia** (por defecto son 2 instancias). 5 000 000 de huecos para 3 000 000 de dispositivos, y 4 000 000 con una tarjeta caída. Lo que se reinicia es una tarjeta, así que tarjetas más pequeñas hacen tormentas más pequeñas: una tarjeta deja caer 600 000 dispositivos, una quinta parte de la flota. Con 4 tarjetas, un reinicio dejaría exactamente 3 000 000 de huecos, sin ningún margen.
- **Reconnect jitter de 30 s** (por defecto es 0). Las 4 instancias que quedan aceptan 4 × 10 000 = 40 000 conexiones por segundo. 600 000 dispositivos repartidos en 30 s vuelven a 20 000 por segundo, la mitad de eso, así que no se rechaza ninguno.
- **Despachadores 4 × 64** (por defecto son 2 y 8). Un hueco de despachador se ocupa durante su propio trabajo (los 100 ms del worker), el acuse de recibo del dispositivo y la escritura en la base de datos: unos 0,3 s, así que 600 órdenes por segundo mantienen ocupados unos 180 huecos. 256 huecos están ocupados en torno al 70 % en una tarde normal. Un hueco que espera a un dispositivo casi no trabaja, así que una concurrencia alta es barata. Con 2 instancias (128 huecos) los despachadores no dan abasto ni siquiera en una tarde normal: la cola crece y el p95 llega a unos 11 164,5 ms.

«Un nodo del broker se reinicia para una actualización» mata la primera tarjeta de broker en el segundo 20 y la devuelve en el 50, en una ejecución de 150 segundos, con el objetivo de conectados bajado al 75 %. La proporción de conectados cae al 80 % con la caída y vuelve a subir a medida que los 600 000 dispositivos regresan durante los 30 segundos siguientes. No se rechaza ninguna conexión, y la prueba pasa sin errores y con un p95 de unos 254,2 ms.

«Las redes domésticas se vuelven lentas» añade 2 segundos a cada acuse de recibo de los dispositivos entre el segundo 20 y el 50, en una ejecución de 120 segundos, y permite un p95 de 20 s. Los despachadores están ocupados en torno al 91 % durante la ejecución; las órdenes esperan en la cola y se entregan unos segundos tarde. El móvil recibió su respuesta en cuanto la orden quedó registrada. La prueba pasa sin errores, sin nada perdido y con un p95 de unos 6540,9 ms.

## Por qué falla el primer intento

Un primer intento habitual tiene los mismos brokers, la misma ingesta y las mismas bases de datos, pero deja el Reconnect jitter de los dispositivos en 0 y hace que la Command API entregue cada orden ella misma, con 4 instancias en lugar de una cola y despachadores. Cuesta unos 1239 $ al mes y supera «Una tarde normal» con un p95 de unos 134,9 ms: sin cola, una orden es más rápida, y los 256 huecos de la API están ocupados en torno al 45 %.

Falla las dos pruebas ocultas, cada una por uno de los motivos de la lección.

El reinicio del broker: 600 000 dispositivos se reconectan en los mismos 100 ms. Las 4 instancias que quedan aceptan unos 4000 en ese momento y rechazan el resto; los dispositivos rechazados vuelven a intentarlo todos juntos un segundo después, y se les rechaza otra vez. En torno al 96,293 % de las peticiones de la prueba son errores, casi todos esos rechazos repetidos. Los brokers tenían sitio; los dispositivos no les dieron tiempo. El jitter solo ayuda si la ventana es lo bastante ancha: con 10 s (60 000 por segundo frente a 40 000) todavía falla en torno al 12,162 % de las peticiones; con 15 s (justo 40 000 por segundo) pasa, sin nada de margen.

Las redes domésticas lentas: cada orden ocupa ahora un hueco de la API durante más de 2 segundos. 600 por segundo necesitan bastante más de mil huecos, la API tiene 256, y las peticiones de los móviles se encolan detrás hasta que se agota su tiempo de espera. Falla en torno al 2,207 % de las peticiones, frente a un límite del 0,1 %. Más instancias de la API no lo arreglan a un precio razonable: con 8 (unos 1519 $) todavía falla en torno al 1,951 %; con 20 instancias pasa, a unos 2359 $, por encima del presupuesto.

La idea: una flota por MQTT tiene dos clases de espera. Los dispositivos que esperan para reconectarse se tienen que repartir, para que el reinicio de un broker sea un relleno lento y no una tormenta. Y la plataforma que espera a los dispositivos va en una cola con workers dimensionados para ello, para que el móvil reciba su respuesta enseguida y una red lenta retrase las órdenes en lugar de hacerlas fallar.

## Lo que el simulador deja fuera

Aquí los dispositivos no envían sus lecturas por su conexión MQTT: las lecturas llegan al servicio de ingesta como peticiones, y los brokers solo mantienen conexiones y llevan los mensajes hacia los dispositivos. El acuse de recibo del dispositivo es una llamada externa, así que una orden para un dispositivo desconectado (por ejemplo, uno que todavía se está reconectando tras el reinicio) no se guarda para él: MQTT real la conserva en la sesión persistente del dispositivo y la entrega al reconectarse, que es lo que da QoS 1 con una sesión persistente. El ajuste de QoS de los brokers, los mensajes retenidos, las suscripciones compartidas y el coste de los saludos TLS durante una tormenta tampoco se simulan. Los dispositivos reales además esperan cada vez más cuando se les rechaza; aquí reintentan tras una espera fija, repartida en el jitter.

## Cosas que probar

- Pon el Reconnect jitter en 10 s sobre la referencia y ejecuta el reinicio del broker. ¿Cuántos errores hay?
- Junta las cinco tarjetas de broker en una sola tarjeta de 5 instancias. ¿Qué hace ahora el reinicio?
- Quita la cola y dale 8 instancias a la Command API. Ejecuta «Las redes domésticas se vuelven lentas» y compara los errores y la factura.
