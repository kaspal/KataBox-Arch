# Editorial

## Hacia dónde va la carga

En un día normal el registro está tranquilo: 480 descargas de trozos, 102 consultas de etiquetas y 18 subidas por segundo. Dos instancias Go de la API del registro lo atienden con margen de sobra.

El despliegue tiene otra forma. 3000 nodos descargan cada uno una imagen nueva de unos 3 GB, 192 trozos de 16 MB, en unos 30 segundos: 3000 × 192 ÷ 30 = 19 200 descargas de trozos por segundo, 40 veces el ritmo normal. Cada nodo resuelve además la etiqueta, así que las consultas de etiquetas suben a unas 4 veces lo normal. Y las peticiones son casi idénticas: casi todos los nodos piden los mismos 192 trozos (la prueba oculta hace la popularidad muy pronunciada, Zipf 1,8), y ninguna caché los ha visto antes, porque la imagen es nueva (todas las cachés empiezan vacías).

Si cada descarga llega a la API del registro, la API ocupa un hueco por cada una mientras S3 responde, unos 50 ms o más. 19 200 descargas por segundo necesitan unos 1000 huecos ocupados a la vez, y el propio S3 tiene unos 1000 huecos de petición en este modelo. La capacidad no es el problema en un día normal. El despliegue sí.

## El diseño de referencia

Los nodos (y la CI) hablan solo con una CDN (CloudFront, con sus valores por defecto). Detrás, un AWS ALB lleva a la API del registro (Go, 2 instancias, el valor por defecto), que lee y escribe los trozos en S3 y guarda las etiquetas y los manifiestos en PostgreSQL.

Una descarga de trozo se puede cachear, así que la CDN la responde en el borde cuando tiene una copia. Un fallo pasa hasta la API y S3, y el borde guarda una copia cuando vuelve la respuesta, así que todos los nodos siguientes aciertan. La opción «Agrupar fallos (protección de estampida)» de la CDN está activada: los nodos que fallan en el mismo trozo mientras la primera petición está en camino esperan su respuesta en lugar de ir también al origen. Las consultas de etiquetas y las subidas no se pueden cachear: atraviesan la CDN hasta el balanceador de carga. Conecta los nodos solo a la CDN. Si también pueden llegar directamente al balanceador, las descargas se reparten entre los dos caminos y la mitad se salta el borde.

Cuesta unos 2683 $ al mes: la CDN 1712 $ (cada petición que pasa por ella cuesta 1,00 $ por millón en este modelo, incluidas las consultas de etiquetas y las subidas que deja pasar, y además cobra los bytes de las respuestas que envía, a 0,085 $ por GB), S3 546 $, PostgreSQL 260 $, la API 140 $ y el ALB 25 $. «Un día de trabajo normal» pasa sin errores y con un p95 de unos 110,7 ms, con la API ocupada en torno al 11 %. El p95 lo marca la cola larga de trozos que casi nadie descarga, que siguen yendo a S3.

«3000 nodos despliegan una imagen nueva» dura 30 segundos con la CDN vacía al principio. Pasa sin errores y con un p95 de unos 7,8 ms. La primera petición de cada trozo nuevo falla, los nodos que lo piden mientras tanto esperan esa respuesta, y el borde guarda una copia; a partir de ahí, las descargas de la flota son aciertos. La API está ocupada en torno al 18 % y S3 en torno al 2 %.

Solo una propiedad cambia respecto a su valor por defecto: la protección de estampida, para la manada de fallos idénticos del despliegue. Los trozos se nombran por su digest y nunca cambian, así que una copia en caché nunca puede estar desactualizada: un TTL de un día o de un año sería igual de seguro. En estas pruebas cortas, la hora por defecto ya guarda todos los trozos que necesita el despliegue.

## Por qué falla el primer intento

El primer diseño obvio es el mismo registro sin la CDN: los nodos llegan directamente al ALB, la API y S3. Cuesta unos 1353 $ al mes y pasa «Un día de trabajo normal» con un p95 de unos 143,2 ms, con la API ocupada en torno al 30 %.

El despliegue lo rompe. 19 200 descargas por segundo se encuentran con 128 huecos de la API. La API está ocupada al 100 %, sus colas se llenan, y fallan cerca del 90,1 % de todas las peticiones de la prueba, con un p95 de unos 670,8 ms. Los nodos no pueden arrancar sus contenedores.

Comprar servidores de API no lo arregla. Con 20 instancias (unos 2613 $ al mes) la API aguanta, pero S3 pasa a ser el cuello de botella: está ocupado al 100 % y sigue fallando cerca del 12,8 % de las peticiones. Con 40 instancias (unos 4013 $, por encima del presupuesto) sigue fallando cerca del 10,8 %. El registro no puede servir los mismos bytes 3000 veces en 30 segundos desde un solo bucket, por mucho cómputo que tenga delante.

La lección: un despliegue son miles de peticiones idénticas de un contenido que nunca cambia. Responde las copias en el borde, y el origen ve cada trozo una sola vez.

## Lo que el simulador deja fuera

El ancho de banda no se modela: en la vida real, los 9 TB que mueve un despliegue son lo primero que satura un origen, y llenan los enlaces de red aunque queden huecos de petición libres. El simulador también cobra la transferencia de la CDN como si cada respuesta fuera pequeña, no un trozo de 16 MB; las CDN reales cobran cada byte, y las opciones dentro del clúster (una caché de paso para cada grupo de nodos, o nodos que comparten capas entre sí) evitan esa factura. Los despliegues reales también se escalonan desde el orquestador (una actualización progresiva con un límite de exceso), lo que reparte las descargas; esta prueba supone un despliegue que empieza en todas partes a la vez. La línea de coste de la prueba cuenta toda la tormenta como si durara el mes entero; el presupuesto usa el día normal.

## Cosas que probar

- Conecta los nodos a la CDN y al balanceador de carga a la vez y ejecuta la prueba oculta. ¿Cuántas descargas siguen llegando a la API?
- Quita la CDN y dale a la API 20 instancias. ¿Qué tarjeta falla ahora?
- Acorta el TTL de la CDN a 10 segundos y ejecuta el despliegue. Los trozos nunca cambian: ¿qué te aporta un TTL corto?
