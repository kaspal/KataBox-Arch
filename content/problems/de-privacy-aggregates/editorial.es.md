# Editorial

## A dónde van los datos

Dos reglas tiran en direcciones opuestas. Los eventos de viaje en bruto solo pueden guardarse en la UE. Los KPI del grupo tienen que guardarse en EE. UU. Algo tiene que cruzar la frontera, y la pregunta es qué.

Sigue un evento de viaje. Se publica en un stream, que lo guarda, y se escribe en el lago, que lo guarda otra vez. Los dos tienen que estar en una región con la etiqueta `eu`. El almacén de KPI tiene que estar en una región con la etiqueta `us`. Así que el pipeline en bruto vive en la UE, el almacén en EE. UU., y lo único que puede viajar entre ellos es lo que aprobó el equipo de privacidad: los recuentos y sumas por ciudad y hora, sin ningún usuario en ellos.

Eso decide dónde corre la agregación. Si los eventos en bruto van primero a EE. UU. y se agregan allí, la propia copia rompe la regla, por poco que EE. UU. la guarde. Si el resumen corre en la UE, junto al lago, lee los eventos en bruto donde están y solo manda al otro lado su resultado. Cada una de sus 150 tareas lee su ciudad del lago y escribe una fila de KPI en el almacén, a un salto de 70 ms.

Luego el tamaño. Un hueco del Procesador de streams retiene cada evento unos 60 ms, hasta que está en el lago. A 1000 eventos por segundo son unos 60 huecos ocupados; en el pico de la tarde, 2000 por segundo, unos 120. Una instancia de Flink tiene 4 huecos, y el stream necesita al menos tantas particiones como huecos ocupados.

## El diseño de referencia

Una región **eu-central** (etiqueta de residencia `eu`) contiene el pipeline en bruto: un AWS ALB, 2 Servidores de aplicaciones Go (los colectores), un Stream Apache Kafka con 256 particiones, un Procesador de streams Apache Flink con 40 instancias (160 huecos) y una Tabla lakehouse Apache Iceberg, conectados en ese orden. En la misma región, una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 1 instancia (4 ejecutores) está conectada con Query al lago y con Query al almacén. Una región **us-east** (etiqueta de residencia `us`) contiene un AWS ALB, 2 Servidores de aplicaciones Go para el dashboard y un Almacén de datos Snowflake con los KPI. El Cliente llama a los dos ALB: solo el camino de la UE llega a un stream, y solo el de EE. UU. llega al almacén, así que cada tipo de petición encuentra el suyo.

Cuesta unos 5154 $ al mes: 2800 $ de la tarjeta de Flink, 1460 $ del almacén, 236 $ del lago, 175 $ del nodo de lotes, 153 $ de Kafka, 280 $ de los cuatro Servidores de aplicaciones y 50 $ de los dos ALB. Los ajustes cambiados: las particiones de Kafka (6 por defecto) y las instancias de Flink (2 por defecto) están dimensionadas para el pico de la tarde; la tarjeta de lotes tiene 1 instancia en lugar de 4, porque un nodo termina el resumen a tiempo.

"Una tarde normal, con el resumen de cada hora" corre con un p95 por evento de unos 146 ms, sin errores y sin infracciones de residencia. La tarjeta de Flink está ocupada alrededor del 39 % durante la prueba, y el resumen termina unos 193 s después de empezar, dentro de sus 300 s. "Pico de la tarde: el doble de tráfico durante tres minutos" mantiene el p95 en unos 146 ms; el resumen termina en unos 191 s, y no hay infracciones.

¿Por qué 40 instancias de Flink? Con 30 (120 huecos) el pico de la tarde necesita más o menos tantos huecos como hay: el atasco crece y el p95 llega a unos 6,4 s. Con 24 llega a unos 50 s. 40 dejan en el pico alrededor de un tercio de los huecos libres.

Para el reto de coste, un diseño de prueba se queda en el 62 % del coste de la referencia, por debajo del objetivo del 65 %. Mantiene las mismas regiones y el mismo resumen, escribe los KPI en un Almacén de datos ClickHouse (250 $ al mes frente a los 1460 $ de Snowflake), ejecuta un Servidor de aplicaciones en cada región y baja la tarjeta de Flink a 31 instancias (124 huecos). Lo que sacrifica es el margen: en el pico de la tarde sus huecos están casi todos ocupados, justo por encima de las 30 instancias que fallan.

## Por qué falla el primer intento

Un primer intento habitual copia lo que el grupo ya hace con sus negocios de EE. UU.: los colectores de la UE reenvían cada evento al pipeline central del grupo en us-east, donde un stream de Kafka, una tarjeta de Flink y un lago en bruto alimentan un resumen de Spark junto al almacén de KPI. Son las mismas tarjetas, del mismo tamaño, así que cuesta los mismos 5154 $ al mes. Su p95 por evento es de unos 217 ms, algo más lento, porque cada publicación cruza el océano.

Falla "Una tarde normal, con el resumen de cada hora" y "Pico de la tarde: el doble de tráfico durante tres minutos" de la misma manera: Dropped Requests, por infracciones de residencia. Cada evento en bruto lo acepta un stream en us-east y se escribe en un lago en us-east, dos infracciones por evento, unos mil eventos por segundo. La latencia está bien y no se pierde nada; los datos simplemente están en el sitio equivocado. Agregarlos después en EE. UU. no deshace la copia.

Otros primeros intentos:

- **Todo en la UE.** Pasar el almacén a eu-central mantiene en la UE todos los eventos en bruto, pero el dashboard de KPI se sirve entonces desde la UE, en contra de la regla del grupo: Dropped Requests en las dos pruebas.
- **Un procesador de streams más pequeño.** 30 instancias de Flink pasan la tarde normal pero no el pico de la tarde (p95 de unos 6,4 s), como arriba.

## Lo que el simulador deja fuera

El simulador comprueba dónde se guardan los datos: streams, almacenes de datos y cachés. No comprueba dónde se procesan. Una tarjeta de Spark en us-east que lee directamente el lago de la UE pasa aquí las pruebas, con los mismos números que la referencia, pero se lleva al otro lado de la frontera cada evento en bruto para agregarlo; una regla de privacidad real normalmente también lo prohíbe, y por eso el enunciado pide mantener el procesamiento en la UE. El resultado del resumen se declara libre de datos personales; en la realidad, los grupos pequeños aún pueden identificar a personas (un viaje en un pueblo a las 3 de la mañana), y los equipos suprimen o agrupan esas celdas antes de exportar. Aquí todos los usuarios están en la UE, así que todos los eventos van a los colectores de la UE; una empresa con usuarios en varios continentes también tendría que enrutar cada evento según dónde está su usuario. El resumen lee los eventos de su ciudad en una sola llamada; el escaneo de la hora, la organización de los ficheros y el particionado quedan fuera. Las copias de seguridad, los logs y las métricas no se comprueban. Los precios son las cifras didácticas del registro, y la regla es la del enunciado, no asesoramiento legal.

## Cosas que probar

- Pasa la tarjeta de Spark de la referencia a us-east y ejecuta las dos pruebas. Aquí pasa; explica por qué no debería.
- Da a la tarjeta de Flink de la referencia 30 instancias y ejecuta la prueba oculta: mira cómo crece el atasco del stream durante el pico.
- Pasa el almacén a eu-central y ejecuta la prueba visible: ¿qué tipo de petición rompe ahora las reglas?
