# Editorial

## Adónde va la carga

Dos flujos comparten este diseño. Las preguntas (5 por segundo) son lentas y caras: un embedding, una búsqueda vectorial y una llamada al modelo de chat de unos 1100 tokens, que es casi toda la factura. Los cambios (20 por segundo) son baratos pero muchos: una escritura en la base de datos que el comerciante espera, y después un embedding y una escritura del vector que nadie espera, salvo cada comprador que pregunte a continuación por ese producto.

La frescura es la latencia del segundo flujo, medida al completarse: desde que el comerciante guarda hasta que el nuevo vector del producto está en el índice. El límite es el mismo p95 de 10 s que el de las respuestas. Así que la pregunta no es si el índice se actualiza, sino cuánto espera un cambio por el camino, en un día normal y en el minuto de más trabajo.

Las pruebas ocultas presionan esa espera. "Un gran comerciante importa una nueva lista de precios: seis veces los cambios" envía unos 120 cambios por segundo durante 90 s. "El stream de cambios cae durante 20 s" mata el Stream en el segundo 20 de una prueba de 120 s; su límite es un p95 de 30 s, y no se puede perder ningún cambio.

## El diseño de referencia

El Cliente web llama a Servidores de aplicaciones Go (2 instancias). Para una pregunta llaman a una tarjeta NVIDIA Triton con Tipo de modelo "Embeddings", a una tarjeta vectorial Qdrant con Vectores (millones) 2 y a una tarjeta de API de Claude. Para un cambio escriben en un catálogo PostgreSQL. Los cambios confirmados del catálogo van a un Stream Apache Kafka con 48 particiones (captura de cambios), consumido por un Worker Celery con Concurrencia por instancia 32, que llama a la misma tarjeta de embeddings y escribe el vector en Qdrant.

Cuesta unos 42 496 $ al mes: 40 075 $ por los tokens del modelo de chat, 1468 $ por las GPU de embeddings, 260 $ por el catálogo y otros 260 $ por la base de datos vectorial, 153 $ por el Stream, y 140 $ por los Servidores de aplicaciones y otros 140 $ por los Workers. El 71 % del presupuesto.

En un día normal el p95 es de unos 2,8 s, fijado por las preguntas; un cambio llega al índice en una fracción de segundo. En la importación de la lista de precios los Workers están ocupados alrededor del 41 % y el p95 es de unos 0,55 s: ahora casi todas las peticiones son cambios, y cada cambio está fresco en alrededor de medio segundo. Cuando el Stream cae durante 20 s, la base de datos guarda los cambios confirmados en su log (su búfer de CDC aguanta 300 s) y los publica cuando vuelve el Stream; los Workers se ponen al día, el p95 es de unos 13,3 s y no se pierde ningún cambio.

En 20 semillas la peor prueba usó como mucho el 50 % de un límite (el p95 de la caída del stream).

Cada cambio respecto a un valor por defecto tiene un motivo:
- **Tipo de modelo "Embeddings"** en la tarjeta Triton: es el modelo de embeddings, no un clasificador.
- **Vectores (millones) 2**: el índice guarda unos 2 millones de productos, y una búsqueda sobre menos vectores por shard es más rápida.
- **48 particiones**: un Stream entrega un mensaje por partición a la vez, y un cambio ocupa a un Worker unos 0,2 s (el trabajo propio del Worker, el embedding y la escritura del vector). Con las 6 particiones por defecto el camino procesa unos 30 cambios por segundo, suficiente para un día normal y muy poco para 120.
- **Concurrencia por instancia 32**: los Workers pasan casi todo el tiempo esperando la llamada de embeddings y la escritura, así que más hilos por instancia no cuestan nada aquí, y 64 huecos siguen el ritmo de 48 particiones con margen.

El reto de coste no encontró nada al 80 % de este coste o menos: los tokens del modelo de chat son alrededor del 94 % de la factura.

## Por qué falla el primer intento

Un primer intento habitual mantiene el catálogo como fuente de verdad y vuelve a generar los embeddings en un lote cada noche: el mismo diseño, pero el Stream lo consume una tarjeta Apache Flink con una Ventana Fija (tumbling) cuya Duración de la ventana es de 86 400 s, que genera los embeddings de los cambios del día cuando se cierra la ventana. Cuesta más o menos lo mismo, unos 43 495 $ al mes.

Falla todas las pruebas, incluido el día normal, porque ninguno de los cambios de una prueba llega al índice antes de que se cierre la ventana, la noche siguiente. El simulador cuenta cada uno con su antigüedad cuando terminan la ejecución y su vaciado, así que el p95 es de unos 86 s en el día normal, unos 116 s en la importación de la lista de precios y unos 144 s en la caída del stream: en la vida real sería de hasta un día. Cada respuesta sobre un producto cambiado hoy está desactualizada.

Enviar los cambios por un stream no basta por sí solo. Con CDC y Workers pero con los tamaños por defecto (6 particiones, Workers con Concurrencia por instancia 8), el día normal pasa con unos 2,8 s y la caída del stream con unos 18,3 s, pero la importación de la lista de precios falla: llegan unos 120 cambios por segundo y pasan unos 30 por segundo, así que la cola crece durante toda la importación y el p95 vuelve a pasar de un minuto.

La idea es esta: en un RAG sobre datos en vivo, el índice es una copia de la base de datos, y su frescura es una latencia como cualquier otra. Mueve la copia con el propio stream de cambios de la base de datos para que cada cambio confirmado se procese una vez, en el momento en que ocurre, y dimensiona las particiones del stream y sus consumidores para la mayor ráfaga de cambios que esperas, no para la media.

## Compromisos

- **CDC o una escritura desde el Servidor de aplicaciones.** El Servidor de aplicaciones podría publicar él mismo cada cambio después del commit. Una caída entre el commit y la publicación perdería ese cambio para siempre; CDC lee el log de la base de datos, así que un cambio confirmado siempre se publica, y la prueba de la caída del stream lo muestra esperando en lugar de desaparecer.
- **Compartir las GPU de embeddings.** Las preguntas y los cambios usan la misma tarjeta de embeddings. Aquí tiene poca carga (alrededor del 9 % ocupada durante la importación); una importación más grande podría ralentizar las preguntas de los compradores, y entonces una tarjeta aparte para el camino de los cambios las protegería.
- **Un trabajo nocturno sigue teniendo su sitio**: un reprocesado completo cuando cambias el modelo de embeddings. Solo que no puede ser la forma en que el índice se mantiene al día.

## Lo que el simulador deja fuera

El simulador no comprueba lo que dice una respuesta, así que una respuesta desactualizada solo se ve como la latencia del cambio, no como un precio equivocado; la ejecución cuenta los cambios sin terminar con su antigüedad cuando acaba, así que los 86 s del primer intento representan "hasta mañana por la noche". Los cambios de un mismo producto mantienen su orden a través del Stream, como hacen las particiones de Kafka con clave por producto; los borrados y el troceado de una descripción larga en varios vectores no se simulan. La velocidad de la tarjeta de embeddings es la cifra didáctica del registro para un modelo en Triton.

## Para probar

- Vuelve a poner las particiones del Stream en 6 y ejecuta la importación de la lista de precios. Mira cómo crece la cola.
- Sustituye los Workers por la tarjeta Flink nocturna y ejecuta "Un día normal". Compara el p95 con la duración de la ejecución.
- Pon la Concurrencia por instancia de los Workers en 4 y ejecuta la importación de la lista de precios. Averigua si ahora el límite son las particiones o los huecos de los Workers.
