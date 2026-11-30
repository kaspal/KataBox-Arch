# Editorial

## Adónde va el tiempo

En el pico llegan 600 búsquedas por segundo. La caché responde las populares, y el resto va a lo que haga la búsqueda. En la SQL Database una búsqueda `LIKE '%palabra%'` lee todas las filas, unos 200 ms de mediana; en un Search Index la misma búsqueda tarda unos 20 ms, porque las palabras se indexaron de antemano.

Ese factor de diez es todo el problema. Una tarjeta PostgreSQL tiene 100 conexiones. A 200 ms por búsqueda, termina como mucho unas 500 búsquedas por segundo, y solo si todas las conexiones están ocupadas todo el tiempo. Una tarjeta Elasticsearch tiene 26 hilos de búsqueda (2 shards de 13), y a 20 ms cada uno termina unas 1300 por segundo por un precio parecido.

En una tarde normal la caché aparta suficientes búsquedas de la base de datos para que cualquiera de las dos opciones funcione. Un domingo por la tarde llega el triple de búsquedas, y la gente busca platos nuevos: las búsquedas se reparten entre muchas más palabras, la caché tiene menos de ellas, y la mayoría pasa.

## El diseño de referencia

Un AWS ALB envía las búsquedas a 2 Go App Servers. Estos leen los resultados en cache-aside de una Redis Cache (2 GB, TTL de 300 s) y, en un fallo, buscan en una tarjeta Elasticsearch Search Index, unida por una arista Replicate a una segunda tarjeta Elasticsearch. Todas las tarjetas tienen sus valores por defecto. Cuesta unos 689 $ al mes: 500 $ las dos tarjetas Elasticsearch, 140 $ los App Servers, 25 $ el ALB y 24 $ Redis. Las recetas siguen en PostgreSQL, de donde las lee el proceso nocturno; esa base de datos no está en el camino de la búsqueda, así que no forma parte del diseño.

En "Una tarde normal" la p95 es de unos 45 ms, sin errores. Cada tarjeta Elasticsearch está ocupada en torno a un 7 %.

"Se cae un nodo de búsqueda" mata la primera tarjeta Elasticsearch a los 20 s. Durante los pocos segundos hasta que las comprobaciones de salud lo detectan, algunas búsquedas todavía se le envían y fallan; después, cada fallo de caché va a la réplica. Falla en torno al 0,44 % de las peticiones, por debajo del 2 % que permite la prueba, y la p95 se queda en unos 45 ms.

"Domingo por la tarde: el triple de búsquedas, de platos nuevos" triplica las búsquedas a partir del segundo 20, durante 30 s, y aplana su popularidad de Zipf 1,0 a 0,7 durante toda la prueba. La p95 sube a unos 55 ms, sin errores, y cada tarjeta Elasticsearch está ocupada en torno a un 27 %.

Por qué dos tarjetas Elasticsearch: una sola tarjeta no tiene una copia a la que recurrir. Sin la réplica, la pérdida del nodo hace fallar en torno al 18,6 % de las peticiones: todas las búsquedas que la caché no puede responder, desde el segundo 20 hasta el final. La segunda tarjeta también duplica los hilos de búsqueda, que la avalancha del domingo usa.

Por qué la caché: no es lo que hace pasar el diseño. Sin ella, el diseño cuesta unos 665 $ y sigue superando las tres pruebas, pero la pérdida del nodo da en torno a un 1,67 % de errores, cerca del límite del 2 %, porque cada búsqueda llega al índice. Por 24 $ al mes, la caché responde las búsquedas populares sin tocar el índice.

## Por qué falla el primer intento

Un primer intento habitual busca donde ya están las recetas: un AWS ALB, 2 Go App Servers, una Redis Cache y la base de datos PostgreSQL ejecutando `LIKE '%palabra%'`. Cuesta unos 449 $ y supera las dos pruebas visibles. En una tarde normal la p95 es de unos 363 ms, y la base de datos está ocupada en torno a un 38 %.

El domingo por la tarde la base de datos se cae. Las búsquedas que fallan en la caché ocupan cada una una conexión durante unos 200 ms, la base de datos está ocupada en torno a un 92 % durante la prueba, su cola se llena, y los App Servers la esperan hasta que se quedan sin huecos propios. Falla en torno al 42,6 % de todas las peticiones, y la p95 llega a unos 1,8 s.

Más bases de datos son una salida cara. Con una primaria y una réplica (las lecturas se reparten entre ambas) y 4 App Servers, el coste es de unos 849 $ y la avalancha sigue fallando, con en torno a un 7,6 % de errores. Con una tercera tarjeta PostgreSQL supera la prueba, por unos 1109 $ al mes, por encima del presupuesto, y cada tarjeta sigue leyendo todo el texto de las recetas en cada búsqueda.

La idea es esta: buscar una palabra en cualquier parte del texto es una lectura completa en una base de datos, cada vez. Un índice de búsqueda hace esa lectura una sola vez, al construir el índice, así que cada búsqueda cuesta una fracción del tiempo. Y un índice es un nodo como cualquier otro: dale una réplica para que perder uno no detenga el buscador.

## Lo que el simulador deja fuera

La relevancia, el orden de los resultados, la reducción a la raíz y la tolerancia a erratas no se simulan: una búsqueda es solo una llamada de 20 ms que devuelve 8 KB. El coste de un escaneo `LIKE` se modela como un tiempo fijo por búsqueda; uno real crece con la tabla. Mantener el índice al día (el proceso nocturno, o la captura de cambios como en Búsqueda en un marketplace) no forma parte de este problema. Un clúster real de Elasticsearch coloca él mismo las réplicas de los shards en otros nodos; aquí una réplica es una segunda tarjeta unida por una arista Replicate, y el ajuste replicas de la tarjeta es solo una nota. La búsqueda de texto completo de PostgreSQL (`tsvector` con un índice GIN) también evitaría el escaneo; el simulador no tiene forma de distinguirla de un escaneo `LIKE`, así que este problema usa un Search Index.

## Cosas que probar

- Quita la segunda tarjeta Elasticsearch y ejecuta "Se cae un nodo de búsqueda".
- Quita la Redis Cache y vuelve a ejecutar "Se cae un nodo de búsqueda". Compara los errores.
- En el primer intento, añade réplicas de PostgreSQL de una en una hasta que la avalancha del domingo pase. Compara el coste con la referencia.
