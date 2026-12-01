# Solución comentada

## Adónde va la carga

Casi nada son mensajes. 10 000 000 de usuarios reciben cada uno un cambio de estado más o menos cada 200 segundos: 10 000 000 ÷ 200 = 50 000 mensajes por segundo, que una sola instancia Phoenix (50 000 por segundo) podría enviar sola. Las peticiones también son ligeras: 4500 lecturas de la lista de amigos y 500 cambios de estado por segundo.

La carga son las propias conexiones. Cada una ocupa unos 20 KB de memoria de una pasarela, esté inactiva o no: 10 000 000 × 20 KB son unos 200 GB. Una instancia Phoenix admite 1 000 000 de conexiones, pero con los 8 GB de memoria por defecto solo puede mantener 8 GB ÷ 20 KB = 400 000. La presencia a este tamaño es un problema de memoria.

La prueba oculta trata del momento en que esas conexiones se mueven. Una pasarela se reinicia durante un despliegue: todos sus usuarios se caen a la vez y quieren volver a entrar. Las demás pasarelas necesitan sitio para ellos, y necesitan dejarlos entrar a un ritmo que puedan llevar: cada instancia acepta 2000 conexiones nuevas por segundo.

## El diseño de referencia

El Client (una aplicación móvil) se conecta a través de un AWS ALB a 5 tarjetas WebSocket Gateway Phoenix de 3 instancias cada una, con la Memoria subida a 32 GB, así que cada instancia mantiene su 1 000 000 de conexiones completo. Son 15 000 000 de huecos para 10 000 000 de usuarios, llenos al 67 %. La Variación al reconectar (jitter) del Client está en 120 s. Las peticiones van a 2 Go App Servers, que leen y escriben el estado en un almacén Redis y publican los cambios en un tema NATS; 3 instancias Celery de notificador con concurrencia 32 lo consumen. Cuesta unos 1519 $ al mes: 1050 $ por las 15 instancias de pasarela, 210 $ por los notificadores, 140 $ por los App Servers, 70 $ por NATS, 25 $ por el ALB y 24 $ por Redis.

Por qué estos números:

- **Memoria 32 GB.** 32 GB ÷ 20 KB son 1 600 000, así que manda el límite propio de la instancia, 1 000 000. Con los 8 GB por defecto, las mismas 15 instancias mantienen 6 000 000: la referencia falla «Una tarde normal» con el 95,3 % de sus intentos de conexión rechazados.
- **5 tarjetas de 3.** La prueba tumba una tarjeta entera, así que dimensiona para perder una: las 4 tarjetas restantes mantienen 12 000 000. Con 4 tarjetas de 3 (1309 $), tras el reinicio solo caben 9 000 000, y falla el 17,3 % de las peticiones.
- **Variación al reconectar 120 s.** Una tarjeta caída tira 2 000 000 de usuarios. Las 12 instancias restantes aceptan 12 × 2000 = 24 000 por segundo. Repartidos en 120 s, los usuarios vuelven a unos 16 700 por segundo, en torno al 70 % de eso, así que no se rechaza ninguno.
- **Notificadores 3 × 32.** Un cambio de estado ocupa un hueco de notificador unos 0,12 s; 500 por segundo necesitan unos 60 huecos, y 96 los dejan ocupados en torno al 62 %.

«Una tarde normal» se supera con una p95 de unos 7,6 ms y sin errores, con todos los usuarios conectados.

«Una pasarela se reinicia durante un despliegue» tumba la primera tarjeta de pasarela en el segundo 20 y la devuelve en el 50, en una prueba de 180 segundos, y baja el objetivo de conectados al 70 %. La parte conectada cae al 80 % en ese momento y vuelve a subir a medida que los 2 000 000 de usuarios regresan durante los dos minutos siguientes. No se rechaza ningún intento: ningún error, y una p95 de unos 7,9 ms.

Para el reto de coste, un diseño de prueba sale por 1110 $, el 73 % del coste de la referencia, por debajo del objetivo del 75 %. Mantiene las pasarelas de 32 GB y el jitter de 120 s, pero usa 13 instancias de pasarela (dos tarjetas de 2 y tres de 3), un App Server, una instancia de notificador con concurrencia 32, un tema Redis Pub/Sub, un almacén Redis más pequeño y un AWS Global Accelerator delante. Con 13 instancias tiene menos margen: perder una tarjeta de 3 deja 10 000 000 de huecos para 10 000 000 de usuarios.

## Por qué falla el primer intento

Un primer intento habitual tiene la misma plataforma, con las mismas 15 instancias de pasarela, la misma memoria y el mismo back end, pero deja la Variación al reconectar del Client en 0. Cuesta los mismos 1519 $ y supera «Una tarde normal».

Cuando cae la primera tarjeta, sus 2 000 000 de usuarios intentan reconectar todos en los mismos 100 ms. Las supervivientes aceptan 24 000 por segundo, unos 2400 en ese momento, y rechazan al resto. Los usuarios rechazados esperan la espera de 1 s del Client y lo intentan de nuevo, otra vez todos juntos, y se rechazan otra vez. El 99,5 % de las peticiones de la prueba son errores: casi todos son esas reconexiones repetidas y rechazadas. Las pasarelas tenían el sitio; lo que no tenían era el tiempo.

El jitter solo ayuda si la ventana es lo bastante amplia. Con 30 s, los usuarios vuelven a unos 67 000 por segundo, casi el triple de lo que aceptan las supervivientes: 50,6 % de errores. Con 60 s, unos 33 000 por segundo: 19,7 % de errores. Con 90 s (unos 22 000 por segundo, justo por debajo de 24 000) la prueba se supera, con poco margen.

La idea es esta: diez millones de conexiones inactivas se dimensionan por memoria, con el margen de una tarjeta de sobra, y la ventana de reconexión debe cumplir usuarios caídos ÷ ventana ≤ ritmo de aceptación de las supervivientes. La ventana más amplia no cuesta nada más que tiempo: los usuarios de la tarjeta reiniciada esperan hasta dos minutos a sus puntos.

## Lo que el simulador deja fuera

Los clientes reales también alargan su espera de forma exponencial cuando se les rechaza; aquí reintentan tras una espera fija, repartida en el jitter. Un despliegue real reinicia las pasarelas una a una y puede vaciar las conexiones poco a poco antes de parar; aquí una tarjeta cae de golpe. Cada usuario recibe cambios de estado al ritmo medio de la plataforma: no se modela quién es amigo de quién, ni el reparto de un cambio entre muchos amigos. Tampoco se simulan los límites de conexiones del propio ALB, el coste de los saludos TLS, las redes móviles que cortan conexiones ni los latidos que mantienen vivas las conexiones inactivas.

## Para probar

- Pon la Variación al reconectar del Client en 60 s en la referencia y ejecuta la prueba de la pasarela. ¿Cuántos errores?
- Deja el jitter en 120 s pero sube las Conexiones nuevas por segundo de cada pasarela. ¿Cuánto puede estrecharse la ventana?
- Vuelve a poner la Memoria de las pasarelas en 8 GB y ejecuta «Una tarde normal». ¿Cuántas instancias necesitarías en su lugar?
