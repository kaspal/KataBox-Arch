# Solución comentada

## Adónde va la carga

En una tarde normal llegan cada segundo 2910 descargas de trozos y 90 búsquedas de actualizaciones. Las búsquedas son fáciles: un App Server en Go y PostgreSQL apenas las notan.

El problema son los trozos, y no por cuántos son. Cada uno ocupa 8 MB, así que una tarde normal ya envía unos 23 GB por segundo, y el día del parche («Día de parche» lleva las descargas de trozos a 20 veces el ritmo normal, 58 200 por segundo, y las búsquedas de actualizaciones a 4 veces) envía casi 4 Tbps. Ningún origen envía eso. El diseño solo funciona si el borde envía casi todos los trozos y el almacenamiento de objetos envía cada trozo al borde pocas veces.

El almacenamiento de objetos tiene su propio límite en este modelo: una tarjeta S3 atiende unas 1000 lecturas a la vez, cada una de unos 50 ms de mediana. En la prueba del día del parche está ocupado al 99 % con unas 16 700 lecturas por segundo. Así que el número que decide el diseño es cuántas peticiones de trozos fallan en la CDN.

## El diseño de referencia

Los lanzadores hablan solo con una CDN (CloudFront) cuyo TTL es de una semana (604 800 s, lo máximo que permite la tarjeta). Los trozos vienen de S3, detrás de ella. Las búsquedas de actualizaciones no se pueden cachear, así que la CDN las pasa a un AWS ALB, a la Update API (Go, con sus 2 instancias por defecto) y a PostgreSQL, que guarda los manifiestos.

Cuesta unos 9133 $ al mes: la CDN 8549 $ (cada petición que pasa por ella cuesta 1,00 $ por millón en este modelo, también las búsquedas de actualizaciones, y además cobra 0,085 $ por GB de las respuestas que envía), PostgreSQL 260 $, la Update API 140 $, S3 159 $ y el ALB 25 $. «Una tarde normal» pasa sin errores y con un p95 de unos 27,1 ms. En torno al 5 % de las peticiones de trozos todavía fallan, unas 150 lecturas por segundo, y S3 está ocupado en torno al 1 %: son los trozos de versiones viejas que casi nadie descarga, que nadie le había pedido antes a la CDN.

«Día de parche» dura 120 segundos con 20 veces las descargas. Pasa sin errores y con un p95 de unos 25,6 ms. S3 está ocupado en torno al 19 %: los fallos crecen con el tráfico, pero se quedan cerca del 5 % de él.

Por qué una semana: un trozo se nombra con un hash de sus bytes, así que nunca puede cambiar bajo su nombre. Una copia en caché nunca es incorrecta, por vieja que sea. Una corrección no necesita que la CDN olvide nada: el manifiesto de la nueva versión nombra trozos nuevos, y los manifiestos vienen de la Update API, que la CDN no cachea. Un TTL largo hace que un trozo que se pide una vez por hora siga en el borde la próxima vez. En estas pruebas cortas, el TTL por defecto de una hora da el mismo resultado; los que fallan son los cortos.

## Por qué falla el primer intento

Un primer intento habitual tiene las mismas tarjetas, pero pone el TTL de la CDN en 60 segundos, para que «una corrección llegue a los jugadores en un minuto». Supera «Una tarde normal» con un p95 de unos 110,7 ms y sin errores, y cuesta unos 10 519 $ al mes: más que la referencia, porque ahora S3 cobra en torno a la mitad de las peticiones de trozos, unas 1470 lecturas por segundo (1545 $), y está ocupado en torno al 9 %.

Un TTL de un minuto convierte la CDN en un simple paso para la cola larga. Cualquier trozo que no se pida al menos una vez por minuto ha caducado antes de su siguiente petición, así que esa petición va a S3. Con 2 000 000 de trozos, eso son la mayoría.

El día del parche esto lo rompe. Los trozos populares siguen acertando, y en torno al 29 % de las descargas fallan, unas 16 700 lecturas por segundo: S3 está ocupado al 99 %, sus colas se llenan y descarta lecturas. Falla en torno al 2,598 % de las peticiones, frente a un límite del 0,1 %, y el p95 sube a unos 322,4 ms. Los jugadores ven sus descargas atascadas.

La idea: una CDN solo protege al origen de las copias que todavía guarda. El contenido que nunca cambia bajo su nombre se debe cachear tanto como se pueda, y la frescura le toca al manifiesto, pequeño y sin cachear, que lo nombra. Un TTL de 300 segundos todavía pasa, con poco margen (en torno al 0,058 % de errores y S3 ocupado en torno al 86 %); uno de 60 no.

## Lo que el simulador deja fuera

El ancho de banda no se modela: un trozo cuesta una petición, pese a sus 8 MB, y la CDN cobra la transferencia de una respuesta pequeña, no de 8 MB. En la vida real, los bytes son lo primero que se le acaba a un origen, y la factura de la CDN es sobre todo transferencia de datos. Aquí la CDN es una sola caché; una real tiene cientos de puntos de presencia, cada uno con su copia, y normalmente un escudo de origen (un nivel intermedio) para que el origen vea un fallo por trozo en lugar de uno por ubicación. Los lanzadores reales además descargan varios trozos a la vez y reanudan tras un fallo, y muchas tiendas reparten un parche por redes entre pares o cachés de los proveedores de internet.

## Cosas que probar

- Ejecuta «Día de parche» sobre la referencia con el TTL en una hora, luego en 300 segundos y luego en 60 segundos. ¿Dónde se queda S3 sin capacidad?
- Quita la CDN y conecta los lanzadores directamente a S3. ¿Qué prueba falla, y por cuánto?
- Compara la línea de S3 en la factura con un TTL de una semana y de un minuto en «Una tarde normal». ¿Qué diseño es más barato?
