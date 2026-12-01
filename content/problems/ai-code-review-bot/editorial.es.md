# Solución comentada

## Adónde va la carga

Cada webhook necesita una llamada al modelo y una llamada al servicio Git. La del modelo es la larga: unos 1,1 s hasta el primer token, unos 0,8 s para leer 4000 tokens de prompt y unos 0,8 s para escribir 80 tokens. En un día normal el p95 hasta completar está por debajo de 5 s, muy dentro de los 10 s del servicio Git.

El límite que importa son los tokens, no las peticiones. 3 revisiones por segundo son 180 por minuto, menos del 10 % de las 2000 peticiones por minuto. Pero cada revisión gasta unos 4080 tokens, así que la cuenta gasta unos 734 000 tokens por minuto: el 61 % de los 1 200 000 permitidos.

Las dos pruebas ocultas rompen la suposición de «unos 3 s»:

- **«El proveedor recorta tu límite de tokens»**: del segundo 20 al segundo 80, el límite de tokens de la cuenta baja a 200 000 por minuto, unas 0,8 revisiones por segundo. En cuanto se gasta lo permitido en el minuto, la mayoría de las llamadas se rechazan con un 429.
- **«La API del modelo se vuelve lenta»**: del segundo 20 al segundo 60, cada llamada al modelo tarda 8 s más, así que una revisión tarda unos 11 s.

## El diseño de referencia

Un AWS ALB envía los webhooks a 2 Go App Servers. Cada uno publica el webhook en una Cola Amazon SQS y responde al servicio Git al momento: la entrega sale bien en milisegundos, haga lo que haga el modelo. 2 Celery Workers consumen la cola, llaman a una tarjeta Claude API (Tipo de modelo Chat) y publican la revisión en el servicio Git. La cola tiene una Cola de mensajes fallidos, para que una revisión que sigue fallando se guarde en vez de perderse; la prueba la cuenta igualmente.

Cambian dos propiedades respecto a sus valores por defecto:

- **Reintentos máximos 10 en la cola** (3 por defecto). Un mensaje fallido vuelve a los 1, 2, 4, 8, 16 y después 32 segundos. Con 3 reintentos un mensaje se rinde unos 7 segundos después de su primer fallo, mucho antes de que acabe un recorte de un minuto. Con 10 sigue intentándolo unos tres minutos. Con los 3 por defecto, el mismo diseño falla la prueba del recorte de tokens: sus revisiones acaban en la Cola de mensajes fallidos.
- **Concurrencia por instancia 32 en los Workers** (8 por defecto). Durante la lentitud una revisión ocupa su hueco unos 12 s, así que 3 por segundo necesitan unos 36 huecos. Los 16 huecos por defecto solo terminarían unas 16 ÷ 12 ≈ 1,3 revisiones por segundo. Un hueco de worker pasa la mayor parte del tiempo esperando al modelo, así que los huecos de más no cambian el precio de los Workers.

Cuesta unos 82 262 $ al mes. Los tokens del modelo son 81 946 $; los App Servers y los Workers, 140 $ cada uno, el ALB 25 $ y SQS unos 10 $. En un día normal el p95 hasta completar es de unos 4580 ms, los Workers están ocupados en torno al 16 % y no hay errores.

Cuando el proveedor recorta el límite, los Workers siguen sacando revisiones, y las rechazadas vuelven a la cola a esperar su turno. Las revisiones llegan tarde, pero llegan todas: un p95 hasta completar de unos 66 s (como mucho unos 67 s en 20 semillas, por debajo de los 180 s de la prueba), sin errores, sin pérdidas y sin ninguna en la cola de fallidos. Cuando el modelo se vuelve lento, los Workers llevan más revisiones a la vez (ocupados en torno al 27 % en la ejecución) y el p95 hasta completar es de unos 12,1 s, sin errores.

Para el reto de coste, la búsqueda de pruebas no encontró nada más barato que la referencia: casi toda la factura son tokens, y todos los diseños gastan los mismos tokens. Este problema no tiene reto de coste.

## Por qué falla el primer intento

El primer intento es un manejador de webhooks que hace toda la revisión antes de responder: el mismo ALB y los 2 Go App Servers, que llaman a la tarjeta Claude API y después al servicio Git. Cuesta unos 82 111 $ y supera un día normal: su p95 es de unos 4316 ms, por debajo de los 10 s del servicio Git, sin errores.

Cuando el proveedor recorta el límite, cada llamada al modelo rechazada hace fallar el webhook, y nadie lo vuelve a intentar: en torno al 23,7 % de las pull requests se quedan sin revisión. Cuando el modelo se vuelve lento, una revisión tarda unos 11 s, más que los 10 s del servicio Git, y el servicio Git abandona en torno al 32,8 % de las entregas de la ejecución. El modelo responde más tarde, pero ya no queda nadie a quien responder.

La idea es esta: un webhook es una petición del sistema de otro, con su tiempo límite y su política de reintentos. Acéptalo, guárdalo y responde al momento; haz el trabajo lento y limitado desde una cola, con reintentos que duren más que el mal minuto del proveedor.

## Lo que el simulador deja fuera

No se juzga la calidad de la revisión. Los servicios Git reales firman sus webhooks y envían cada actualización de una pull request como un evento aparte; aquí cada webhook es una revisión, no hay deduplicación de pushes seguidos, ni se comprueba si un commit más nuevo dejó obsoleta una revisión anterior. La API del servicio Git no tiene límite aquí. El número de tokens sale de las medias indicadas; los diffs reales varían mucho más, y los muy grandes se suelen partir o recortar. Una bajada de nivel del proveedor se modela como un recorte del límite de tokens durante un minuto.

## Para probar

- Devuelve los Reintentos máximos de la cola a 3 y ejecuta «El proveedor recorta tu límite de tokens». ¿Adónde van las revisiones?
- Devuelve los Workers a 8 huecos cada uno y ejecuta «La API del modelo se vuelve lenta». ¿Cuánto tarda en despejarse el atraso?
- En el primer intento, sube el Tiempo límite del Cliente a 60 000 ms y vuelve a ejecutar la lentitud. Después pregúntate si el servicio Git te dejaría hacerlo.
