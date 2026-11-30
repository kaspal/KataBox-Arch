# Solución comentada

## Adónde va la carga

Con 2000 peticiones/s, unas 1000 son consultas de versiones, unas 998 son descargas de tarballs y unas 2 son publicaciones. Nada de eso es mucho trabajo para las máquinas: una instancia de App Server Go tiene 64 huecos, y un miembro PostgreSQL responde miles de consultas por segundo. Las dos partes difíciles están en otro sitio.

- **Las descargas.** El almacenamiento de objetos tarda unos 50 ms de mediana y mucho más en su cola. La mitad de las peticiones son descargas, así que, si cada una va al almacenamiento de objetos, el p95 es el p95 del almacenamiento de objetos.
- **La frescura.** La lista de versiones del paquete más popular se lee más de cien veces por segundo. Si una copia en caché vive 5 minutos, todas las instalaciones de esos 5 minutos se pierden la versión que se acaba de publicar.

Los tarballs y las listas de versiones necesitan un trato opuesto: uno no cambia nunca y la otra cambia con cada publicación.

## El diseño de referencia

- **Las descargas** van de los gestores de paquetes a una CDN CloudFront, que pide a S3 lo que no tiene. Un tarball no cambia nunca, así que una copia en la CDN nunca es obsoleta, y el TTL por defecto de una hora está bien.
- **Las consultas** pasan por un Load Balancer AWS ALB hasta la Registry API, un App Server Go con las 2 instancias por defecto. Lee primero una Cache Redis y, si falla, PostgreSQL.
- **Las publicaciones** pasan por el mismo Load Balancer hasta la Publish API, un segundo App Server Go con 2 instancias. Guarda el tarball en S3, escribe la versión en PostgreSQL y después escribe la lista de versiones nueva en el mismo Redis. Esa última llamada es una escritura directa (write-through): la Cache tiene la lista nueva en cuanto termina la publicación.

Cuesta unos 3307 $ al mes, de los que la CDN se lleva unos 2615 $, con un p95 de cerca de 22 ms.

La única propiedad que cambia es el **TTL de la Cache: 3600 segundos** (por defecto 300). Con write-through, el TTL ya no decide lo fresca que está una lista: cada publicación reemplaza su propia entrada. El TTL solo decide cuánto tiempo sigue en caché una lista que no cambia, así que uno más largo mantiene más paquetes calientes. Con los 300 segundos por defecto el diseño también pasa, con un p95 de cerca de 25 ms.

«Día de lanzamientos: una ola de publicaciones» multiplica las publicaciones por 20, hasta unas 40 por segundo, y admite como mucho un 2 % de consultas obsoletas. Con write-through solo son obsoletas cerca del 0,03 %, y el p95 es de unos 34 ms, porque las publicaciones esperan a S3 y ahora son el 2 % de las peticiones.

## Por qué falla el primer intento

Un primer intento habitual es casi igual: la CDN para los tarballs, la Registry API con Redis y su TTL por defecto de 300 segundos, y la Publish API. Pero la Publish API escribe solo en S3 y en PostgreSQL, y deja la Cache en paz. Cuesta lo mismo, unos 3307 $, y supera «Un día normal» con un p95 de cerca de 29 ms.

En el día de lanzamientos cerca del 15 % de las consultas son obsoletas, más de siete veces el límite. Una Cache cache-aside nunca se entera de una escritura: una lista que se guardó en caché justo antes de una publicación se sirve hasta 5 minutos más. Los paquetes populares son los más leídos y también los que más publican, así que sus copias obsoletas son las que se leen miles de veces.

Un TTL más corto estrecha la ventana, pero no la cierra. Con 30 segundos cerca del 8 % de las consultas son obsoletas. Con 5 segundos es cerca de un 2,0 %, justo en el límite, y la base de datos vuelve a cargar cada lista popular cada 5 segundos. Subir el TTL a una hora sin write-through lo empeora: cerca de un 16 %.

El otro primer intento deja fuera la CDN y manda las descargas directamente a S3. Cuesta solo unos 1661 $, pero su p95 en «Un día normal» es de unos 109 ms, por encima del objetivo de 80 ms: la mitad de las peticiones esperan ahora al almacenamiento de objetos.

La lección: cachea todo el tiempo que quieras lo que no cambia nunca, y cuando algo cambie, escribe el valor nuevo donde miran los lectores en vez de esperar a que caduque el viejo.

## Lo que el simulador deja fuera

El simulador cobra la CDN por petición y no cobra la transferencia de datos. En un registro real, el tráfico de tarballs se mide en terabytes, y servirlo directamente desde el almacenamiento de objetos cuesta en transferencia mucho más que la CDN. Los registros reales también purgan en la CDN la copia de una lista de versiones al publicar; aquí las listas de versiones no pasan por la CDN.

## Para probar

- Borra el enlace de la Publish API a Redis y ejecuta «Día de lanzamientos: una ola de publicaciones».
- Después pon el TTL de la Cache en 5 segundos y vuelve a ejecutarla.
- Borra la CDN, conecta los gestores de paquetes directamente a S3 y ejecuta «Un día normal».
