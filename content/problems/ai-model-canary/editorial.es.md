# Solución comentada

## Adónde va la carga

Cada petición es una llamada al modelo. En vLLM una llamada tarda unos 200 ms en empezar, lee el prompt a unos 5000 tokens por segundo (80 ms para 400 tokens) y escribe unos 30 tokens a un máximo de 80 tokens por segundo, más despacio cuando la GPU está ocupada: unos 0,7 s para un correo típico, 1,2 s para uno largo. Con 60 peticiones por segundo hay unas 45 en curso. Con los 16 Huecos de lote por GPU por defecto, 2 instancias tienen 32 huecos: muy pocos. Con 32 huecos por GPU, las GPU estaban ocupadas al 98 % en un día normal y el p95 era de unos 3,4 s.

Las dos pruebas ocultas despliegan una versión nueva del Microservicio en el segundo 20, y una persona la revierte a mano 60 segundos después:

- **«El modelo nuevo rompe su formato de salida»**: la mitad de las respuestas de la versión nueva no son tres respuestas bien formadas, y el servicio devuelve un error para ellas. La prueba admite un 0,5 % de errores.
- **«El modelo nuevo es mucho más lento»**: la versión nueva responde bien, pero tarda 1,5 s más por petición. La prueba mantiene el límite de 2000 ms de p95.

## El diseño de referencia

Un AWS ALB envía las peticiones al servicio del modelo de respuestas, un Microservicio con 2 instancias. Llama a una tarjeta de Inferencia de modelos vLLM con 2 instancias, el Tipo de modelo en Chat y los Huecos de lote por GPU subidos de 16 a 64. En el Microservicio cambian tres ajustes de despliegue:

- **Despliegue por etapa al 10 %**: una versión nueva llega primero a una décima parte de las instancias del servicio, es decir, a una décima parte de las peticiones.
- **Tiempo de observación de 60 s**: cada etapa dura un minuto antes de la siguiente. Solo tiene que ser más largo que lo que tardan los health checks en ver una etapa mala (aquí 2 s; un análisis canario real compara tasas de error y latencia durante minutos). Con un Tiempo de observación de 0, la versión va a todas partes a la vez diga lo que diga el porcentaje por etapa.
- **Reversión automática activada**: los health checks detectan la etapa mala 2 segundos después de que empiece y la revierten.

Cuesta unos 1633 $ al mes: 1468 $ las dos GPU, 140 $ el servicio y 25 $ el ALB. En un día normal las GPU están ocupadas en torno al 37 %, el p95 es de unos 1264 ms y no hay errores.

Cuando el modelo nuevo rompe su formato, llega al 10 % de las peticiones durante unos 2 segundos, y falla la mitad de ellas: en torno a un 0,11 % de errores en toda la ejecución, frente a un límite del 0,5 %. Cuando el modelo nuevo es lento, ese mismo 10 % va lento durante 2 segundos, y el p95 no se mueve: unos 1264 ms, sin errores.

Cada ajuste cuenta por sí solo. Medido sobre el mismo diseño:

- Solo la reversión automática (todo a la vez, revertido a los 2 s): en torno a un 0,95 % de errores en la prueba del formato. Durante esos 2 segundos todos los usuarios reciben el modelo malo.
- Solo las etapas (10 % por etapa, 60 s de observación, sin reversión automática): la versión mala se queda en el 10 % de las peticiones todo el minuto, hasta la reversión a mano. En torno a un 3,5 % de errores en la prueba del formato, y un p95 de unos 2158 ms en la prueba lenta.
- Una primera etapa mayor (25 %, 60 s de observación, reversión automática) sigue pasando, con un 0,24 % de errores: el tamaño de la primera etapa decide cuántos usuarios ven un modelo malo.

Para el reto de coste, la búsqueda de pruebas no encontró nada por debajo del 96 % del coste de la referencia (1563 $): las dos GPU hacen falta para la carga de un día normal, y los ajustes de despliegue son gratis. Este problema no tiene reto de coste.

## Por qué falla el primer intento

El primer intento tiene las mismas tarjetas y las mismas GPU, con los ajustes de despliegue por defecto del Microservicio: Despliegue por etapa al 100 %, Tiempo de observación 0 y sin reversión automática. Un día normal pasa exactamente igual que con la referencia.

Cuando el modelo nuevo rompe su formato, todas las instancias lo ejecutan desde el segundo 20 hasta la reversión a mano en el segundo 80: falla en torno al 33,7 % de todas las peticiones. Cuando el modelo nuevo es lento, cada petición tarda 1,5 s más durante ese minuto. Cada una ocupa un hueco del servicio durante más tiempo, los huecos del servicio se llenan (82 % de ocupación en la ejecución) y se descartan peticiones: en torno a un 8,0 % de errores, con un p95 de unos 4860 ms.

La idea es esta: un modelo nuevo es un despliegue como cualquier otro, y es más probable que un cambio de código que falle de una forma que las pruebas no vieron. Muéstralo primero a pocos usuarios, y deja que sea el sistema, no una persona, quien lo retire.

## Lo que el simulador deja fuera

No se juzgan las respuestas del modelo nuevo: aquí un modelo «malo» es uno que devuelve errores o responde despacio. Un canario real también compara la calidad de las respuestas (cuántas veces eligen los usuarios una sugerencia, cuántas rechaza la comprobación de formato), y eso lleva minutos u horas de tráfico, no 2 segundos. En el simulador, la reversión automática detecta cualquier despliegue un intervalo de health check después de que empiece una etapa, así que solo tiene sentido con un despliegue que de verdad es malo. Aquí los pesos del modelo forman parte de la versión del servicio; en la práctica suelen cargarlos los servidores de GPU, y cambiarlos lleva tiempo. No se modela el tráfico en sombra (mandar copias de las peticiones al modelo nuevo sin mostrar sus respuestas).

## Para probar

- Activa la Reversión automática en el primer intento sin cambiar los otros dos ajustes, y ejecuta «El modelo nuevo rompe su formato de salida».
- Pon el Tiempo de observación de la referencia en 0 y ejecuta la misma prueba. ¿De qué ajuste dependía el porcentaje por etapa?
- Desactiva la Reversión automática en la referencia y ejecuta «El modelo nuevo es mucho más lento». ¿Hasta dónde llega la versión antes de la reversión a mano?
