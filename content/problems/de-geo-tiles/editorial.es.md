# Editorial

## A dónde va el tiempo

El renderizado son 2700 segundos-ejecutor de trabajo en 1000 celdas. Repartido por igual entre 20 ejecutores, son unos 135 s, más la sobrecarga por tarea (1000 × 0,2 s ÷ 20 = 10 s). Pero no se reparte por igual. Las celdas siguen las carreteras, y la celda de la ciudad más densa son unos 360 s de trabajo en una sola tarea, más que toda la ventana de 300 s. Una tarea corre en un solo ejecutor, así que ningún número de nodos puede terminar esa celda a tiempo: los demás ejecutores terminan todo lo demás y esperan.

"Salting (dividir tareas calientes)" cambia la forma del trabajo. A 16, cada una de las 10 celdas más grandes (el 1 % superior) pasa a ser 16 piezas iguales en ejecutores distintos: la ciudad más densa son 16 piezas de unos 22 s, y la duración del renderizado vuelve a estar cerca del trabajo total dividido entre los ejecutores.

Las teselas son otro problema. Una carga de tesela que va directa al bucket espera al Almacenamiento de objetos: unos 50 ms de mediana, más en la cola, y 300 ms más en un día lento. Cada una de las 500 cargas por segundo lo paga. Una CDN guarda su propia copia de cada tesela que ha servido, durante como mucho su TTL. La popularidad de las teselas es muy desigual, así que la mayoría de las cargas piden una tesela que la CDN ya tiene y nunca llegan al bucket. Solo los fallos pagan la latencia del bucket, y si se quedan muy por debajo del 5 % de las cargas, el p95 ni los ve.

## El diseño de referencia

Un Cliente (500 peticiones/s) llama a una CDN Amazon CloudFront con un TTL de 600 s, conectada con HTTP a una tarjeta de Almacenamiento de objetos Amazon S3, el bucket de teselas. Una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 5 instancias (20 ejecutores) y "Salting (dividir tareas calientes)" a 16 está conectada con Query al mismo bucket. Cuesta unos 4385 $ al mes: 3439 $ de la CDN, 875 $ de los cinco nodos de lotes y 72 $ del bucket.

"Un renderizado normal, con tráfico del mapa" termina el renderizado en unos 150 s y sirve las teselas con un p95 de unos 14 ms. "El bucket de teselas va lento: cada lectura tarda 300 ms más" apenas toca ninguno de los dos: la CDN responde casi todas las cargas (p95 de unos 14 ms), y el renderizado, cuyas escrituras también van más lentas, termina en unos 173 s.

Por qué estos ajustes:

- **Salting a 16**: piezas de unos 22 s hacen que ninguna pieza se acerque a marcar la duración del trabajo. Salting a 4 también pasa (unos 199 s, y 237 s el día lento), pero cada pieza de la ciudad más densa sigue siendo de unos 90 s.
- **5 nodos, no los 4 por defecto**: con salting, más ejecutores sí acortan el renderizado. Cuatro nodos terminan en unos 187 s y unos 216 s el día lento; el quinto nodo, 175 $ al mes, compra unos 40 s de margen.
- **"Agrupar fallos (protección de estampida)" activado**: cuando caduca una tesela popular, las cargas que fallan en ella en el mismo momento esperan una sola respuesta del bucket en lugar de llegar todas a él. las teselas cambian con cada renderizado, así que el enunciado permite una copia en la CDN como mucho un intervalo de renderizado. Más corto es peor aquí: con un TTL de 300 s fallan más cargas, y la prueba del bucket lento llega a un p95 de unos 335 ms; con 60 s, a unos 356 ms.

La CDN es la mayor parte de la factura: 1 $ por millón de cargas, más 0,085 $ por GB por las teselas de 20 KB que envía, unos 2100 $ de sus 3439 $. Merece la pena por la latencia, y cuesta menos de lo que parece: sin ella el bucket cobra unos 2817 $ al mes por las mismas lecturas y sus bytes (0,09 $ por GB), en lugar de unos 72 $.

No hay reto de coste para este problema.

## Por qué falla el primer intento

Un primer intento habitual usa la tarjeta de lotes por defecto (4 nodos, 16 ejecutores, sin salting) y deja que las apps lean las teselas del bucket. Cuesta unos 3517 $ al mes, casi todo por las lecturas del bucket y los bytes que envían.

"Un renderizado normal, con tráfico del mapa" ya muestra el problema del renderizado: la celda más densa necesita por sí sola unos 360 s en un ejecutor, y el renderizado sigue en marcha cuando la prueba termina a los 330 s (un SLO Breach por el plazo). Las teselas van bien en un día normal: el p95 es de unos 135 ms, por debajo del objetivo de 250 ms.

"El bucket de teselas va lento: cada lectura tarda 300 ms más" rompe también el mapa: cada carga espera al bucket, y el p95 sube a unos 434 ms.

Arreglar solo una mitad no basta:

- **Salting sin CDN.** 5 nodos con salting a 16 y sin CDN pasan el renderizado normal (p95 de unos 135 ms), pero el bucket lento sigue llevando el p95 a unos 434 ms.
- **Más nodos sin salting.** 10 nodos siguen dejando que el renderizado llegue tarde: la celda más densa sigue siendo 360 s en un ejecutor.
- **Ejecución especulativa.** Copia una tarea que tarda mucho más que la típica, pero la copia tiene los mismos 360 s de trabajo: el diseño de la referencia con ejecución especulativa en lugar de salting sigue llegando tarde.

## Lo que el simulador deja fuera

Un renderizado de teselas real lee datos de velocidad y geometría de carreteras, dibuja imágenes y escribe muchos ficheros por celda; aquí una tarea es su tiempo de trabajo y una escritura. Aplicar salting a un renderizado real significa cortar una celda densa en subceldas (o teselas) y coser sus bordes, lo que cuesta un trabajo extra que el simulador no cobra. El simulador divide exactamente el 1 % de tareas más grandes; un pipeline real tiene que conocer de antemano sus zonas densas, por el número de carreteras. Aquí la CDN tiene capacidad ilimitada y una sola ubicación; una CDN real tiene muchos nodos de borde, cada uno con su propia copia, y falla un poco más a menudo. Un renderizado nuevo no purga la CDN: las teselas pueden tener hasta su TTL de antigüedad, y por eso el TTL está acotado. La popularidad de las teselas es fija en las pruebas; en la realidad sigue la hora del día y las noticias.

## Cosas que probar

- Pon "Salting (dividir tareas calientes)" a 1 en la referencia y ejecuta la prueba visible: el renderizado llega tarde por muchos nodos que añadas.
- Quita la CDN y conecta el Cliente directamente al bucket: la prueba visible sigue pasando, la oculta no.
- Baja el TTL de la CDN a 300 s y ejecuta la prueba oculta: mira cómo sube el p95 con la tasa de fallos.
