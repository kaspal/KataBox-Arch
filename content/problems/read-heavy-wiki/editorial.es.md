# Solución comentada

## Adónde va la carga
A 4000 peticiones por segundo, unas 3430 son lecturas anónimas, 560 son lecturas con sesión iniciada y 8 son ediciones. Cada lectura sin caché es un hueco de un App Server más una lectura de 48 KB en la base de datos, y una lectura de ese tamaño le cuesta a la base de datos unas 1,75 veces lo que una pequeña.

Las lecturas están sesgadas, y una noticia las sesga mucho más. En «Muere una persona famosa» el tráfico se multiplica por 6 durante 30 segundos, hasta 24 000 peticiones por segundo, y la popularidad se afila hasta un Zipf de 1,3: un artículo se lleva una gran parte de todas las lecturas. Es el mismo texto, enviado una y otra vez.

Las ediciones son pocas, pero caen en los artículos que la gente está leyendo. En «Los editores corren a actualizar la noticia» las ediciones se multiplican por 10, hasta 80 por segundo, las lecturas con sesión iniciada se duplican, y la mayoría de ambas van al artículo famoso. Esa es la prueba de si los lectores ven el texto nuevo.

## El diseño de referencia
Los lectores se conectan solo a una CDN CloudFront, que reenvía los fallos y las páginas con sesión iniciada a un AWS ALB y 2 App Servers Node.js. Los App Servers leen a través de una Redis Cache (cache-aside) delante de PostgreSQL. Una edición se escribe en la primaria de PostgreSQL y luego en Redis (write-through). La CDN guarda una página 5 s, lo máximo que permite la regla de 5 segundos del enunciado, y tiene «Agrupar fallos (protección de estampida)» activado, así que los lectores que fallan a la vez en la misma página esperan una sola respuesta del origen. Las demás tarjetas están en sus valores por defecto: Redis tiene 2 GB, espacio para unos 43 000 artículos de 48 KB, que cubren los famosos.

En «Una tarde normal» cuesta unos 52 050 $ al mes: 51 601 $ la CDN, 260 $ PostgreSQL, 140 $ los App Servers, 25 $ el ALB y 24 $ Redis. El p95 es de unos 41,9 ms, los App Servers están ocupados alrededor de un 32 % y la base de datos alrededor de un 11 %. Cada capa se lleva su parte:
- **La CDN responde las lecturas anónimas.** Sus páginas son iguales para todos, así que el borde responde casi todas. Nunca ocupan un hueco de un App Server.
- **Redis responde las lecturas con sesión iniciada.** Sus páginas son distintas, pero el texto del artículo no. El App Server construye la página alrededor del texto que viene de Redis, y solo el raro artículo que no está en memoria llega a la base de datos.
- **El write-through mantiene Redis al día.** Cache-aside por sí solo nunca se entera de una edición: Redis seguiría entregando el texto que leyó antes del cambio hasta que caducara la entrada. Escribir el texto nuevo en Redis justo después de la base de datos hace que el siguiente lector lo reciba.

«Muere una persona famosa» se ejecuta con un p95 de unos 27,1 ms y sin errores; los App Servers suben a alrededor de un 36 % de ocupación. «Los editores corren a actualizar la noticia» tiene un p95 de unos 31,8 ms y ninguna lectura obsoleta. El momento entre el commit en la base de datos y la escritura en Redis dura un milisegundo o dos, muy dentro de los 5 segundos que permite el enunciado, y ninguna copia de la CDN tiene más que su TTL de 5 segundos.

La CDN es la mayor parte de la factura, porque cobra por cada petición que responde y por cada byte que envía: páginas de 48 KB a 4000 por segundo son la mayor parte de sus 51 601 $. Ese es el intercambio: pagas por lectura en el borde y, a cambio, una multitud leyendo un mismo artículo no les cuesta casi nada a tus servidores. Para el reto de coste, hay un diseño a un 2 % del coste de la referencia (869 $): sin CDN, el ALB delante de 8 App Servers Node.js, con el mismo Redis y el mismo PostgreSQL. Redis ya guarda el artículo famoso, así que los App Servers solo pasan su texto, y 8 de ellos llevan las 24 000 peticiones por segundo ocupados alrededor del 38 %. El objetivo es el 50 % del coste de la referencia. Aquí funciona porque el simulador cobra los bytes que envía una CDN, pero no los que tus servidores envían a los lectores ni la distancia a los lectores lejos de tu región; una wiki real paga las dos cosas, y ahí es donde una CDN se gana su precio (ver más abajo).

## Por qué falla el primer intento
Un primer intento habitual es un AWS ALB delante de 3 App Servers Node.js, cada uno leyendo cada artículo de PostgreSQL. Cuesta unos 495 $ al mes y supera «Una tarde normal» con un p95 de unos 49,1 ms, pero los App Servers ya están ocupados alrededor de un 51 % y la base de datos alrededor de un 44 %.

«Muere una persona famosa» lo rompe. Seis veces más lecturas son seis veces más lecturas en la base de datos, y seis veces más huecos de App Server ocupados mientras esperan. Los App Servers se llenan y descartan peticiones, y falla alrededor del 57,4 % de las peticiones, con un p95 de unos 240 ms. Casi todas esas lecturas pedían el mismo artículo: la base de datos lo volvió a leer para cada una.

Un segundo intento es seguir mandando cada lectura a la base de datos, pero repartirlas entre réplicas de lectura. Con 8 App Servers y PostgreSQL más 3 réplicas, cuesta unos 1625 $ al mes. Sigue fallando «Muere una persona famosa» con alrededor de un 10,3 % de errores.

La idea: cuando la mayoría de las lecturas son iguales, respóndelas desde una copia, tan lejos como pueda ir la copia. Las páginas compartidas van al borde; el texto compartido, a memoria. Y luego asegúrate de que una edición sustituye la copia, en vez de esperar a que caduque.

## Lo que el simulador deja fuera
El descarte de la copia en la CDN tras cada edición no se simula: la referencia guarda una página en el borde como mucho 5 segundos, y el simulador cuenta una copia más antigua como lectura obsoleta. La CDN es una sola caché compartida con espacio ilimitado. Su ancho de banda sí se cobra: con 48 KB por lectura, 4000 lecturas por segundo son unos 500 TB al mes, a 0,085 $ por GB. El de tus servidores no, aunque un origen real lo paga a precio de salida a internet; por eso el diseño del reto sin CDN sale tan barato aquí. Una wiki real también cachea el HTML ya procesado (no solo el texto), guarda el historial de cada revisión y gestiona los conflictos entre ediciones; nada de eso se modela aquí.

## Para probar
- Sustituye Redis por dos réplicas de lectura de PostgreSQL y ejecuta «Los editores corren a actualizar la noticia». Mira la carga de la base de datos.
- Quita la CDN, conecta los lectores al ALB y añade App Servers hasta que «Muere una persona famosa» pase. Compara la factura.
- Reduce Redis a la mitad, a 1 GB, y mira la carga de la base de datos en «Una tarde normal».
