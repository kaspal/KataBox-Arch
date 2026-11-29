# Solución comentada

## Adónde va la carga

En el pico, las 50 claves de clientes envían unas 2 970 peticiones/s entre todas, cerca de 59 cada una. La clave abusiva añade unas 30 más. Es poco trabajo para dos App Servers y una base de datos PostgreSQL. El peligro no es el total, sino que una sola clave puede multiplicar su ritmo sin avisar. En «Una clave inunda la API» la clave abusiva envía 300 veces su ritmo habitual, unas 9 000 peticiones/s extra. Todo lo que hay detrás del borde es compartido, así que si esas llamadas entran, se quedan con los hilos que necesitan los clientes reales.

## El diseño de referencia

Un Rate Limiter (Envoy) en el borde, con un límite de 200 peticiones/s por clave y una ráfaga de 400. Detrás hay 2 App Servers Go y una base de datos PostgreSQL. El diseño completo cuesta unos 430 $ al mes.

Como el Rate Limiter mantiene una cubeta de tokens por clave, la inundación solo vacía la cubeta de la clave abusiva. Sus llamadas extra se descartan en el borde, lo que el juez cuenta como un éxito, y los App Servers nunca las ven. Las otras 50 cubetas siguen llenas.

En «Día de lanzamiento de todos los clientes (×2 durante 15 s)», cada cliente llega a unas 119 peticiones/s. Eso queda holgadamente por debajo del límite de 200, así que no se rechaza a ningún cliente real.

## Por qué falla el primer intento

El primer intento habitual pone un Load Balancer delante de 2 App Servers Go y PostgreSQL. Pasa un día normal. Durante la inundación, el Load Balancer reenvía todas las llamadas, los App Servers se saturan y falla alrededor del 22 % de las peticiones de todos. Los clientes honestos pagan por el comportamiento de una sola clave.

El error contrario es un límite ajustado con una ráfaga pequeña. Un Rate Limiter a 100 peticiones/s por clave parece seguro en un día normal, porque 59 está por debajo de 100. El día de lanzamiento cada cliente necesita unas 119, 19 por segundo por encima del límite. Lo que decide el resultado es la ráfaga. Cada cubeta guarda hasta la ráfaga en tokens de reserva, y está llena cuando empieza el pico. En los 15 segundos un cliente se pasa del límite en unas 285 llamadas. Con la ráfaga por defecto de 100 la cubeta se vacía, el limitador descarta llamadas legítimas y falla cerca del 4,4 % de la ejecución, porque cada llamada descartada cuenta como un error. Con una ráfaga de 300 sigue fallando, un 0,36 %. Una ráfaga de 400 aguanta todo el pico: un 0,004 % de errores, por debajo del límite del 0,1 %. Eso solo funciona porque el pico es corto; a 19 llamadas por segundo de más, 400 tokens duran unos 21 segundos. Deja margen por encima del momento más intenso de un cliente real, no de su media, ya sea en el límite o en una ráfaga que cubra todo el pico.

## Para probar

- Baja el límite por clave a 100 y ejecuta el día de lanzamiento. Después baja la ráfaga a 100 y vuelve a ejecutarlo.
- Pon la ráfaga en 1 y ejecuta un día normal. Las peticiones no llegan espaciadas por igual, así que incluso un límite muy por encima de 59 empieza a descartar llamadas reales.
- Cambia el Rate Limiter por un Load Balancer y añade App Servers hasta que pase la inundación. Compara el coste.