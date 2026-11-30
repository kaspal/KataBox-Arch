# Editorial

## Adónde va la carga

Empieza por los tokens. Un caso de humo son unos 600 + 150 = 750 tokens, así que 4 por segundo son unos 4 × 750 × 60 = 180 000 tokens por minuto: menos de una décima parte de la cuenta. Un caso de la batería son unos 1200 + 250 = 1450 tokens, así que la batería completa a 60 por segundo son unos 60 × 1450 × 60 ≈ 5 200 000 tokens por minuto según las medias (más en la práctica, porque los casos largos suben la media): más de dos veces y media los 2 000 000 de la cuenta. En tiempo real, el bucket de la cuenta, que empieza con la cuota de un minuto, se vacía bastante antes del primer minuto de la batería, y a partir de ahí rechaza llamadas de los dos tipos de evaluación.

Después, quién espera. Un ingeniero espera una prueba de humo, así que los casos de humo necesitan tiempo real. Nadie espera un caso concreto de la batería: solo tiene que estar puntuado antes del informe de la mañana. Ese es justo el trabajo para el que existe la API por lotes: la mitad del precio por token, y sin límite por minuto.

Luego, la capacidad que es tuya. Un caso de la batería ocupa un hueco de Worker unos 1,1 s hasta el primer token, unos 0,24 s para leer 1200 tokens, unos 2,5 s para escribir 250 tokens a 100 tokens por segundo y unos 0,3 s para la escritura en el almacén: unos 4,1 s. A 60 casos por segundo son unos 250 huecos ocupados. En una noche lenta del proveedor cada llamada tarda 2 s más, unos 6,1 s, así que unos 370 huecos. El almacén recibe unas 64 escrituras por segundo (batería y humo) de unos 0,3 s cada una: unos 19 de sus huecos ocupados, y una instancia de ClickHouse tiene 8.

## El diseño de referencia

El camino del humo: los ejecutores de la CI (Tiempo límite 30 000 ms) llaman a un Servidor de aplicaciones Go (2 instancias), que llama a una tarjeta de API de Claude en tiempo real y escribe la puntuación en el almacén.

El camino de la batería: un Planificador Airflow publica cada caso en una Cola de Amazon SQS, conectada a una Cola de mensajes fallidos. Workers de Celery, 6 instancias con una Concurrencia por instancia de 64 (384 huecos), la consumen, llaman a una segunda tarjeta de API de Claude con el "Modo de API" en "Lotes (más barato, más lento)" y escriben la puntuación en el almacén.

El almacén es ClickHouse con 4 instancias (32 huecos).

En la prueba visible cuesta unos 82 243 $ al mes, el 61 % del presupuesto: 33 162 $ de la tarjeta en tiempo real (las pruebas de humo), 47 482 $ de la tarjeta por lotes (la ejecución corta de la batería), 1000 $ de ClickHouse, 420 $ de los Workers, 140 $ del Servidor de aplicaciones, 20 $ del Planificador y 19 $ de SQS. El p95 es de unos 8,0 s, sin errores.

Cada propiedad cambiada respecto a su valor por defecto tiene un motivo:
- **Dos tarjetas de modelo.** Las pruebas de humo tienen la cuenta en tiempo real para ellas solas, y la batería nunca la toca. Un caso de la batería en la tarjeta por lotes se salta los límites por minuto; un caso de humo allí fallaría, porque no está marcado como trabajo que puede esperar.
- **Modo de API: Lotes** en la tarjeta de la batería. Sin límite por minuto, y la mitad del precio por token.
- **Workers: 6 instancias, Concurrencia por instancia 64.** 384 huecos para unos 250 ocupados en una noche normal y unos 370 en una lenta. Un hueco de Worker pasa casi todo el tiempo esperando al modelo, y hasta 8 veces la concurrencia por defecto no cuesta nada más, así que lo que pagas son las instancias. Con 5 instancias la noche lenta llega a un p95 de unos 33,8 s, y con 4 a unos 53,4 s, frente a 30 s.
- **Almacén: 4 instancias.** Unos 19 huecos ocupados de 32. Con 1 instancia las escrituras se acumulan más allá de lo que el almacén puede guardar, y la batería completa falla con cerca de un 8,3 % de errores. Con 2 la batería se puntúa, pero su p95 llega a unos 39,7 s.
- **Tiempo límite de los ejecutores de la CI: 30 000 ms.** El trabajo de la CI le da a cada caso 30 s; con los 5 s por defecto, las respuestas de humo más largas se cortarían (cerca de un 2,7 % de errores en la prueba visible).

"La batería nocturna completa" ejecuta la batería a 60 casos por segundo junto al tráfico de la CI, durante dos minutos. Los Workers están ocupados un 73 % del tiempo, el almacén un 64 %, y la tarjeta por lotes no tiene ningún límite con el que chocar. Las pruebas de humo no lo notan. El p95 es de unos 8,6 s, sin errores y sin nada perdido ni en la Cola de mensajes fallidos.

"La batería nocturna completa en una noche lenta del proveedor" suma 2 s a cada llamada al modelo, en las dos tarjetas. Los Workers están ocupados un 98 % del tiempo, así que algunos casos esperan un hueco en la Cola, y el p95 sube a unos 16,6 s, todavía muy por debajo de 30 s. No hay errores.

Para el reto de coste no hay objetivo: la búsqueda no encontró nada más barato que la referencia por un margen útil (su mejor prueba costaba el 100 % de ella). Los tokens son el 98 % de la factura.

## Por qué falla el primer intento

Un primer intento habitual manda los dos tipos de evaluación por una única tarjeta de API de Claude en tiempo real: el Servidor de aplicaciones y los Workers la llaman los dos. Todo lo demás es igual que en la referencia. En la prueba visible cuesta unos 129 725 $, el 96 % del presupuesto, porque la ejecución corta de la batería paga el precio completo por token. La supera, con el mismo p95 de unos 8,0 s: una ejecución de 6 casos por segundo cabe en la cuenta.

La batería nocturna completa lo rompe. El minuto de tokens de la cuenta se acaba pronto, y el proveedor rechaza llamadas con 429, de los dos caminos:
- Las pruebas de humo fallan. La prueba acaba con cerca de un 3,3 % de errores, y todos son casos de humo: las pruebas de humo son solo un 6 % de las llamadas, así que más o menos la mitad de las ejecuciones de la CI de esa noche ven fallos que no tienen nada que ver con su código.
- Los casos de la batería también fallan. La Cola los reintenta, pero la cuenta se rellena a su ritmo real, muy por debajo de lo que pide la batería, y los casos se quedan sin reintentos y acaban en la Cola de mensajes fallidos: casos que nunca se puntuaron.

La noche lenta falla igual, con cerca de un 3,5 % de errores.

Los arreglos a medias tampoco pasan:
- **Una segunda tarjeta en tiempo real para la batería** protege las pruebas de humo, pero la batería sola sigue siendo más de dos veces y media la cuenta: sus casos se quedan sin reintentos y acaban en la Cola de mensajes fallidos.
- **Una sola tarjeta por lotes para todo** no tiene límite con el que chocar, pero todos los casos de humo fallan, porque una prueba de humo no es trabajo que pueda esperar: cerca de un 40 % de errores en la prueba visible, que son todos sus casos de humo.

La idea es esta: una cuenta del proveedor compartida por trabajo interactivo y trabajo masivo es un recurso que el trabajo masivo se acaba quedando. Sepáralos según quién espera. El trabajo masivo que puede esperar va por la API por lotes, a mitad de precio y sin límite por minuto, en una capacidad que dimensionas para su plazo; el trabajo interactivo tiene la cuenta en tiempo real para él solo.

## Lo que el simulador deja fuera

Una API por lotes real no responde en segundos: envías un fichero de peticiones y los resultados vuelven dentro de una ventana que fija el proveedor (a menudo de hasta 24 horas), así que una batería real envía sus casos en lotes grandes y recoge los resultados, en vez de ocupar un hueco de Worker por caso. El simulador no modela esa ventana como tiempo; solo rechaza las llamadas por lotes del trabajo que alguien está esperando, y por eso funciona el plazo a escala de 30 segundos. Comprueba que la ventana del proveedor cabe antes de tu informe de la mañana. En el simulador cada tarjeta de modelo tiene su propio bucket por minuto; un proveedor real cuenta toda la cuenta junta. Puntuar un caso (comparar la respuesta con la esperada, o pedirle a un segundo modelo que la califique) no se simula, y las puntuaciones en sí no se miden. Un cargador real agruparía muchas puntuaciones en una sola inserción en el almacén.

## Para probar

- Haz que los Workers llamen a la tarjeta en tiempo real y ejecuta la batería completa. Mira cómo empiezan los errores de las pruebas de humo cuando se vacía el bucket de la cuenta.
- Baja los Workers a 4 instancias y ejecuta la noche lenta. Compara los huecos ocupados con casos por segundo × segundos por caso.
- Pon el almacén en 1 instancia y ejecuta la batería completa. Luego busca el menor número de instancias que mantiene el p95 por debajo de 30 s.
