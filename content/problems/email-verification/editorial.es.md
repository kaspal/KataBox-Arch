# Solución comentada

## Adónde va la carga

Con 100 peticiones por segundo, 60 son altas y 40 son clics en un enlace. Cada alta acaba en una llamada al proveedor de correo, así que en un día normal el proveedor recibe 60 llamadas por segundo, muy por debajo de su límite de 100. El almacén de datos y los App Servers tienen poco que hacer.

La prueba oculta cambia un número. A partir del segundo 20, durante 60 segundos, llega el doble de tráfico: 120 altas por segundo. Son 20 por segundo más de las que acepta el proveedor, unos 1200 correos en ese minuto, y ningún número de servidores de tu lado cambia el límite del proveedor. La única pregunta es qué pasa con esos 1200 correos: ¿fallan o esperan?

## El diseño de referencia

Un Client pasa por un AWS ALB hasta 2 Go App Servers, que escriben la cuenta y su token en PostgreSQL. Para un alta, el App Server publica después el correo en una cola RabbitMQ y responde. 2 instancias Celery de Mailer con concurrencia 16 (32 huecos) consumen la cola y llaman al proveedor. Cuesta unos 635 $ al mes: PostgreSQL 260 $, los App Servers 140 $, los Mailers 140 $, RabbitMQ 70 $ y el ALB 25 $.

Los huecos de los Mailers son el freno. Un mensaje ocupa un hueco durante su propio trabajo (unos 100 ms) y la respuesta del proveedor (200 ms de mediana, más la cola lenta). En un día normal los Mailers envían 60 por segundo y están ocupados en torno al 71 %, lo que deja un mensaje en unos 0,38 s, así que 32 huecos envían como mucho unos 84 por segundo. Eso está por encima de los 60 por segundo de un día normal y por debajo de los 100 del proveedor. La concurrencia se subió de 8 a 16 justo por esto: 2 × 8 = 16 huecos enviarían unos 42 por segundo, menos que un día normal.

En un día normal la p95, desde el alta hasta que el proveedor acepta el correo, es de unos 671 ms, sin errores.

«Día de lanzamiento: el doble de altas durante un minuto» dura 180 segundos y admite una p95 de 60 segundos. Las altas nunca esperan al proveedor: el App Server responde en cuanto el correo está en la cola. Durante la avalancha los Mailers están ocupados en torno al 92 % y envían tan rápido como les dejan sus huecos, por debajo del límite, así que el proveedor no rechaza casi nada. El resto de la avalancha espera en la cola y sale después. La p95 queda en unos 20,2 s, sin errores y sin correos perdidos.

Para el reto de coste, un diseño de prueba sale por 495 $, el 78 % del coste de la referencia, por debajo del objetivo del 80 %. Mantiene la misma forma con una instancia de App Server y una instancia de Mailer con concurrencia 32: los mismos 32 huecos en una sola máquina, sin instancia de repuesto si falla.

## Por qué falla el primer intento

Un primer intento habitual usa el mismo borde, 2 Go App Servers y PostgreSQL, y hace que el App Server llame él mismo al proveedor de correo, en línea, sin cola. Cuesta unos 425 $ y supera «Un día normal» con una p95 de unos 529 ms, más rápido que la referencia porque no hay salto por la cola.

El día de lanzamiento falla. 120 altas por segundo chocan con un límite de 100, y cada llamada que pasa del límite se rechaza al momento. Sin cola, un correo rechazado hace fallar la petición, así que el alta falla: el 4,1 % de todas las peticiones de la prueba acaba en error, frente a un límite del 1 %. Son unas 970 personas que intentaron darse de alta el día del lanzamiento y vieron una página de error.

Un segundo intento añade la cola pero da más huecos a los Mailers, para vaciarla antes: 2 instancias con concurrencia 32 (64 huecos). Ahora intentan enviar bastante más de 100 por segundo durante la avalancha. El proveedor rechaza las llamadas de más, la cola reintenta cada una tras 1, 2 y 4 segundos, y los Mailers, todavía demasiado rápidos, siguen chocando con el límite. Tras su tercer reintento, un mensaje se abandona: se pierden 247 correos de verificación, y la prueba falla. Con 128 huecos se pierden 691.

La idea es esta: un límite de envío que no controlas es una capacidad por debajo de la cual tienes que planificar. Pon una cola delante para que una avalancha espere en vez de fallar, y dimensiona los remitentes para que no puedan ir más rápido que el límite.

## Lo que el simulador deja fuera

Aquí el límite del proveedor es un simple cubo por segundo; los proveedores reales también tienen cuotas diarias y reglas de calentamiento para remitentes nuevos. No se simulan los rebotes, los filtros de spam ni la entregabilidad. No hay botón de «reenviar el correo», y los enlaces de verificación no caducan. La cola reintenta con esperas fijas (1, 2 y 4 segundos); un remitente real leería además la cabecera «retry after» del proveedor.

## Para probar

- Pon los Mailers de la referencia con concurrencia 32 (64 huecos) y ejecuta la prueba de lanzamiento. Cuenta los correos perdidos.
- Pon los Reintentos máximos de la cola en 10 con esos 64 huecos. ¿Salvan los reintentos todos los correos, y qué le pasa a la p95?
- Vuelve a poner los Mailers con concurrencia 8 (16 huecos) y ejecuta «Un día normal». Mira cómo crece la cola.
