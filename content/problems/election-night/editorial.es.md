# Solución comentada

## Adónde va la carga

A 500 rps, casi todas las peticiones son recargas, y cada una que responde el Results service le cuesta unos 80 ms. Eso son unos 40 huecos de App Server ocupados toda la tarde: bien para 2 instancias con 128 huecos. Cuando cierran los colegios, el tráfico salta a 40 veces el pico, 20 000 rps, durante un minuto entero. Construidas una a una, eso son unos 1600 huecos: 25 instancias sin ningún margen.

Pero la mayoría de esas recargas piden las mismas páginas. La página nacional y los estados grandes se llevan la mayoría, y cada una cambia como mucho unas pocas veces por segundo. Construir la página nacional cientos de veces por segundo, cuando cada copia puede tener hasta 5 segundos, es trabajo tirado. Una copia de la página terminada, guardada en el edge durante 5 segundos, hace que el servicio construya cada página como mucho una vez cada 5 segundos, la recargue quien la recargue.

## El diseño de referencia

Una CDN CloudFront con un TTL de 5 s y «Agrupar fallos (protección de estampida)» activado está delante de un AWS ALB y del Results service: 2 instancias Go con un tiempo de servicio de 80 ms, el tiempo que da el enunciado para construir una página. El servicio lee los recuentos de PostgreSQL. Los informes de los condados van en sentido contrario: el servicio los publica en una cola RabbitMQ, y 2 Count loaders Celery (tiempo de servicio 10 ms: escribir unos pocos recuentos es poco trabajo) los escriben en la base de datos. Cuesta unos 2049 $ al mes: 1414 $ de la CDN, 260 $ de PostgreSQL, 140 $ del Results service y otros 140 $ de los loaders, 70 $ de la cola y 25 $ del ALB.

En «La tarde antes del cierre de los colegios» el p95 es de unos 164 ms, sobre todo las construcciones de 80 ms y su cola lenta, sin errores y sin lecturas obsoletas. El Results service está ocupado en torno a un 13 %: la CDN responde a la mayoría de las recargas.

«Cierran los colegios electorales» dura 100 segundos y multiplica el tráfico por 40 a partir del segundo 20, durante 60 segundos. La CDN se lleva la tormenta. El servicio sigue construyendo cada página como mucho una vez por TTL, porque la protección de estampida hace que las recargas que fallan en la misma página esperen una sola construcción, así que su carga crece mucho menos que el tráfico: está ocupado en torno a un 47 % durante la prueba. Unas pocas recargas fallan en el primer segundo del pico, mientras se construyen por primera vez páginas que nadie había pedido en los últimos 5 segundos: cerca de un 0,020 % de errores en total. El p95 baja a unos 70 ms, porque casi cada recarga es ahora un acierto de la CDN. Ninguna lectura es obsoleta: cada página se construye con los recuentos actuales de la primaria, y ninguna copia se guarda más de los 5 segundos que permite la regla.

El TTL es un compromiso con un techo fijo. El enunciado permite 5 segundos, y 5 es lo que usa la referencia: la copia más larga que permite la regla es la que más construcciones ahorra. Con un TTL de 1 s, las mismas 2 instancias construyen mucho más a menudo (ocupadas en torno a un 20 % la tarde tranquila en vez de un 13 %), y falla cerca del 6 % de las peticiones de la prueba de la tormenta. Un TTL más largo saldría aún más barato en el origen, pero las cadenas estarían citando cifras de hasta un minuto de antigüedad, y el simulador cuenta esas copias como lecturas obsoletas.

Los informes de los condados pasan por una cola para que una ráfaga de informes al cerrar los colegios espere un momento en vez de competir con las construcciones de páginas por los huecos del servicio. No es lo que permite sobrevivir a la tormenta, y un diseño sin ella puede pasar.

Este problema no tiene reto de coste. La CDN es cerca del 69 % de la factura, y cobra cada recarga.

## Por qué falla el primer intento

Un primer intento habitual es un AWS ALB delante de las mismas 2 instancias Go, que leen y escriben directamente en PostgreSQL. Cuesta unos 425 $ al mes y supera «La tarde antes del cierre de los colegios»: el p95 es de unos 226 ms, y el servicio está ocupado en torno a un 40 %, porque construye cada página que se le pide.

Cuando cierran los colegios, se hunde. 20 000 recargas por segundo necesitan unos 1600 huecos, y tiene 128. Las colas del servicio se desbordan y falla cerca del 92 % de las peticiones de la prueba.

Dos arreglos parecen tentadores y fallan por otros motivos:
- **Más App Servers.** Cada recarga sigue costando una construcción, así que la tormenta necesita unos 1600 huecos: 32 instancias Go, unos 2240 $ al mes solo ellas, para una capa que pasa ociosa todas las demás noches. Con un ALB, una caché y la base de datos, un diseño así cuesta unos 2549 $, por encima del presupuesto.
- **Una caché delante de la base de datos.** No quita la construcción de 80 ms, así que necesita esas 32 instancias igualmente. Y sus copias son más antiguas que los últimos recuentos: con 32 instancias y una Redis Cache con su TTL por defecto de 300 s, cerca del 41 % de las lecturas son obsoletas la tarde tranquila y cerca del 80 % cuando cierran los colegios. Incluso con un TTL de 5 s son cerca del 15 % y del 54 %: las páginas más visitadas cambian más deprisa que eso.

La idea es esta: en una tormenta de recargas, la carga son muchas copias de las mismas pocas respuestas. Cachea la respuesta terminada en el edge, tanto tiempo como permita el producto, y el trabajo del origen deja de crecer con la audiencia.

## Lo que el simulador deja fuera

El simulador cuenta la copia de una CDN como lectura obsoleta cuando le faltan recuentos escritos más de 5 segundos antes, la regla del enunciado, así que comprueba el TTL de la referencia. Las CDN reales suelen juntar en una sola petición al origen los fallos simultáneos de la misma página; en el simulador una CDN solo lo hace con su protección de estampida activada, como en la referencia.

Las webs de resultados reales también usan `stale-while-revalidate`, de modo que una página que ha pasado su TTL se sirve una vez más mientras la CDN trae una nueva, y precalculan las páginas más visitadas cada vez que cambian los recuentos en vez de bajo demanda. Nada de eso se simula aquí.

## Para probar

- Pon el TTL de la CDN en 1 s y ejecuta «Cierran los colegios electorales». Mira lo ocupado que está el Results service y los errores.
- Quita la CDN de la referencia y añade una Redis Cache delante de PostgreSQL. Mira las lecturas obsoletas y después cuenta las instancias que necesita la tormenta.
- Pon el TTL de la CDN en 60 s. El servicio apenas trabaja. Mira las lecturas obsoletas: ¿por qué es la respuesta equivocada?
