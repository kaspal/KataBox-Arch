# Solución comentada

## Adónde va la carga

Una llamada de traducción usa unos 1200 + 120 = 1320 tokens. En el pico de 25 peticiones por segundo, enviarlas todas al modelo son 33 000 tokens por segundo, unos 1 980 000 por minuto: el 66 % de los 3 000 000 de la cuenta. También son 1500 peticiones por minuto, la mitad de las 3000 permitidas. Así que un día normal cabe, y cada llamada cuesta alrededor de medio céntimo (1200 tokens de entrada a 2 $ por millón y 120 de salida a 10 $ por millón).

La prueba oculta, "Una campaña de vacaciones pone 50 anuncios en la portada", dura 180 s y multiplica por 30 los anuncios destacados. Pasan de 1,25 a 37,5 peticiones por segundo, y el sitio entero de 25 a unas 61. Enviadas al modelo, son unas 3675 peticiones por minuto y 4,85 millones de tokens por minuto: muy por encima de los dos límites.

Pero el tráfico de la campaña es el más repetitivo que hay. 400 prompts (50 anuncios en 8 idiomas) se piden unas 37 veces por segundo, así que cada uno vuelve cada 11 s de media. El prompt se construye con instrucciones fijas, el anuncio y el idioma, así que una repetición es el mismo texto byte a byte, y el modelo volvería a escribir la misma traducción. Una caché de claves exactas con el prompt como clave las responde todas después de la primera.

## El diseño de referencia

El Cliente web envía las peticiones a una tarjeta de Servidor de aplicaciones Go (sus 2 instancias por defecto). El Servidor de aplicaciones lee una Caché Redis con 2 GB de memoria y un TTL de 3600 s, en su Modo por defecto "Claves exactas". Si falla la caché, llama a una tarjeta de Inferencia de modelos API de Claude con sus valores por defecto, y la respuesta llena la caché. 1 000 000 de prompts a 2 KB cada uno son unos 2 GB, así que la caché puede guardar todos los pares.

El TTL es la única propiedad cambiada, y lo fija el enunciado: la edición de un anfitrión tiene que llegar a los huéspedes antes de una hora, así que una traducción puede quedarse en caché 3600 s. Con los 300 s por defecto el diseño también pasa, pero cuesta unos 237 698 $ al mes en lugar de 186 760 $: una respuesta guardada una hora se vuelve a pedir muchas más veces antes de caducar, así que llegan menos llamadas al modelo.

Cuesta unos 186 760 $ al mes: unos 186 596 $ de tokens del modelo, 140 $ de los Servidores de aplicaciones y 24 $ del Redis. En un día normal la caché responde alrededor de una cuarta parte de las traducciones de cada día y casi todas las destacadas; el resto de la cola larga, un millón de pares con una curva Zipf suave, está demasiado repartido para repetirse en una hora. El p95 es de unos 3471 ms, marcado por las llamadas que van al modelo, sin errores.

En la campaña, las traducciones destacadas salen casi todas de la caché: la factura del modelo apenas se mueve (unos 188 706 $ al mes con ese tráfico), unas 19 llamadas por segundo, más o menos la mitad del límite de tokens. El p95 baja a unos 3082 ms, porque más respuestas salen de la caché, y los errores son de un 0,02 % más o menos (las respuestas más largas, que pasan de los 5 s del cliente).

El reto de coste no encontró un diseño más barato que pase (no hay reto): lo mejor que encontró tras 30 evaluaciones costaba el 100 % de la referencia. Los tokens son casi toda la factura, y qué prompts se repiten lo fija el tráfico, no el diseño.

## Por qué falla el primer intento

Un primer intento habitual envía cada petición directamente al modelo, sin caché. Como ahora cada petición ocupa su hueco del Servidor de aplicaciones durante toda la llamada al modelo, a menudo se le dan 4 Servidores de aplicaciones en lugar de 2. Cuesta unos 251 609 $ al mes, dentro del presupuesto, y pasa "Un día normal" con un p95 de unos 3611 ms y sin errores.

En la campaña, cada visita a un destacado se convierte en una llamada al modelo: unas 61 llamadas por segundo, por encima de los dos límites por minuto. El cubo de tokens guarda el permiso de un minuto, así que el primer minuto y medio todavía pasa con lo ahorrado; cuando se vacía, alrededor de un tercio de las llamadas recibe un 429. La prueba termina con un 20,8 % de errores más o menos, frente a un límite del 2 %. Con los 2 Servidores de aplicaciones por defecto es peor (alrededor de un 57 % de errores): cada llamada espera unos 2,5 s al modelo, así que también se llenan los 128 huecos de los Servidores de aplicaciones.

La idea es esta: cuando los prompts se repiten palabra por palabra, las respuestas del modelo también. Guárdalas en una caché exacta, con el prompt como clave, y una ráfaga de peticiones idénticas cuesta una llamada por prompt en lugar de una por huésped, tanto en la factura como frente a los límites de la cuenta.

## Lo que el simulador deja fuera

El simulador modela las tasas de acierto, los límites de tokens y su coste, no las traducciones en sí. Un modelo puede redactar la misma traducción de otra forma en una segunda llamada; guardar la primera respuesta hace que los huéspedes vean un texto coherente, que suele ser lo que quieres. Las ediciones no se simulan: el TTL representa cuánto puede envejecer una traducción, y una edición no borra la copia vieja. El caché de prompts del propio proveedor, que cobra más barato un prefijo de prompt repetido, no se modela; aquí una respuesta en caché se salta el modelo por completo. La latencia se cuenta hasta el último token; el streaming no se simula. Los precios son los precios didácticos del registro para un modelo alojado de clase Sonnet. La tarjeta acepta cualquier límite que escribas, por eso el problema los fija.

## Cosas que probar

- Vuelve a poner el TTL de la referencia en 300 s y compara el coste mensual.
- Quita la caché de la referencia y ejecuta la prueba oculta con 2 y luego con 4 Servidores de aplicaciones. ¿Qué errores son 429 y cuáles son Servidores de aplicaciones llenos?
- Multiplica 61 peticiones por segundo por 1320 tokens y 60 s, y compáralo con los 3 000 000 de tokens por minuto.
