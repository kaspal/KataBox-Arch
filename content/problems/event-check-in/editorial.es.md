# Solución comentada

## Adónde va la carga

A 4000 peticiones por segundo, 2000 son comprobaciones y 2000 son accesos. Sin caché, cada comprobación es una lectura en la base de datos y cada acceso es una lectura y una escritura: 6000 llamadas por segundo a una sola tarjeta de PostgreSQL. Cuando el estadio abre sus puertas, el tráfico se multiplica por 3 durante 30 segundos: 12 000 peticiones y 18 000 llamadas a la base de datos por segundo.

Las comprobaciones parecen un trabajo para una caché, pero no para la habitual. Cada una de los 3 millones de entradas se escanea más o menos una vez, así que una caché que se llena con un fallo y olvida a los pocos minutos nunca ve la misma entrada dos veces. La lista de entradas válidas se conoce antes de abrir las puertas; la caché tiene que guardarla entera, toda la noche.

Los accesos son la otra mitad. El 5 % de ellos, 100 por segundo, caen en 200 códigos copiados. Entre la lectura y la escritura de un acceso hay un viaje de ida y vuelta del App Server, y en ese hueco caben dos copias en dos torniquetes.

## El diseño de referencia

Un AWS ALB envía los escáneres a 4 Go App Servers. Las comprobaciones pasan por una Redis Cache, la Valid Tickets Cache, con 4 GB de memoria y un TTL de 43 200 s, hacia la base PostgreSQL Tickets DB. Los accesos van a PostgreSQL, con "Escrituras condicionales (comprobar y escribir en un paso)" activado. Cuesta unos 614 $ al mes: 280 $ de los App Servers, 260 $ de PostgreSQL, 49 $ de Redis y 25 $ del ALB.

Cada propiedad cambiada tiene un motivo:
- **El TTL dura lo que la noche.** 43 200 s son 12 horas, así que una entrada cargada antes de abrir las puertas sigue ahí cuando llega su asistente. Con los 300 s por defecto, la caché olvida las entradas antes de que se escaneen: "El estadio abre sus puertas" falla entonces con alrededor de un 6,2 % de errores y un p95 de unos 230 ms, casi como si no hubiera caché.
- **La memoria guarda todas las entradas.** 3 millones de registros de 1 KB son 3 GB; 4 GB los guardan todos con margen. Los 2 GB por defecto guardan dos tercios, y el resto va siempre a la base de datos.
- **El acceso es un único paso atómico.** Con escrituras condicionales, el acceso es `UPDATE tickets SET used_at = now() WHERE id = ? AND used_at IS NULL`. La base de datos comprueba y marca en el mismo paso, así que cuando dos copias compiten, un asistente entra y el otro escáner muestra «ya usada».

En "Un sábado por la noche con mucho movimiento" el p95 es de unos 35,1 ms, sin errores; a lo largo de la ejecución los App Servers están ocupados alrededor de un 23 % y PostgreSQL alrededor de un 27 %. En "El estadio abre sus puertas" el p95 se queda en unos 35,1 ms, sin errores y sin conflictos; las medias de la ejecución son de alrededor del 46 % y el 54 %.

La caché puede ir un momento por detrás: la comprobación de una entrada que acaba de usarse puede decir todavía «sin usar» (alrededor del 0,1 % de las lecturas en la prueba de apertura de puertas). No pasa nada. La comprobación solo enciende el escáner; el acceso condicional decide quién entra.

Para el reto de coste, un diseño de prueba se queda en el 73 % del coste de la referencia, por debajo del objetivo del 75 %. Mantiene la misma forma, el TTL largo y las escrituras condicionales, con 3 App Servers, una caché de 2 GB y Aurora PostgreSQL en lugar de PostgreSQL.

## Por qué falla el primer intento

Un primer intento habitual es el mismo ALB y los 4 App Servers delante de una sola tarjeta de PostgreSQL, sin caché y sin escrituras condicionales. Cuesta unos 565 $ al mes y supera "Un sábado por la noche con mucho movimiento" con un p95 de unos 35,8 ms. Ya deja pasar copias: en esa ejecución hay unos 37 conflictos, pero esa prueba no los juzga.

"El estadio abre sus puertas" lo rompe de dos maneras. Cada comprobación va a la base de datos, PostgreSQL se ralentiza con 18 000 llamadas por segundo, y los App Servers se llenan esperándola: falla alrededor del 10 % de las peticiones, con un p95 de unos 240 ms. Mientras tanto, los accesos compiten por los códigos copiados: unos 267 conflictos, cada uno un segundo asistente que cruza la puerta con la misma entrada. La prueba no admite ninguno.

La idea es esta: una caché solo ayuda si el dato está en ella cuando se pide. Aquí el dato se conoce de antemano y se lee una vez, así que cárgalo entero y guárdalo toda la noche. Y un límite como «una entrada, una persona» se hace cumplir con una escritura condicional, no leyendo primero y escribiendo después.

## Lo que el simulador deja fuera

La carga de la lista de entradas antes de abrir las puertas no se simula: la caché empieza caliente, como si ya se hubiera cargado. Las entradas vendidas esta noche en taquilla, y las canceladas, también tendrían que llegar a la caché. Los escáneres reales siguen funcionando sin conexión con una copia local de la lista y sincronizan sus accesos más tarde, lo que trae sus propios duplicados que conciliar. Aquí un único nodo de Redis y una única base de datos son puntos únicos de fallo; ninguna prueba los mata.

## Para probar

- Desactiva "Escrituras condicionales (comprobar y escribir en un paso)" en la referencia y ejecuta "El estadio abre sus puertas". Cuenta los conflictos.
- Vuelve a poner el TTL de la caché en 300 s y ejecuta la prueba de apertura de puertas. Mira cómo vuelve la carga a PostgreSQL.
- Baja la caché a 2 GB y compara la carga de PostgreSQL con la que tiene con 4 GB.
