# Editorial

## Adónde va la carga

La mayoría de las 200 peticiones por segundo son vistas de página que cargan el script del widget: unas 187 por segundo, el mismo archivo de 40 KB por sitio para todos los visitantes. No necesitan ningún servidor. Las preguntas son la parte cara: unas 10 por segundo de 998 sitios, 2 del sitio con más tráfico y media petición por segundo del script abusivo en un día normal.

Una pregunta usa unos 400 + 80 = 480 tokens. La cuenta permite 400 000 tokens por minuto, unos 6700 por segundo, así que como mucho unas 14 preguntas por segundo pueden llegar al modelo, para todos los sitios juntos. Es un único fondo compartido. Nada en la cuenta sabe de qué sitio viene una llamada.

Las pruebas ocultas empujan ese fondo desde dos lados. "Un script inunda el widget de un sitio con preguntas inventadas" multiplica el script abusivo por 60, hasta unas 30 preguntas por segundo desde una sola clave de sitio, preguntas aleatorias que ninguna caché puede responder. "La hora de más tráfico: todos los sitios reciben 1,5 veces los visitantes" sube todos los sitios reales a la vez.

## El diseño de referencia

Las vistas de página van a una CDN CloudFront delante de un bucket de Amazon S3 que guarda el script. Las preguntas pasan por un Limitador de tasa Token bucket en Redis (un Límite de 4 por segundo y una Ráfaga de 40 por clave de sitio) hacia Servidores de aplicaciones Go (2 instancias), que leen una Caché Redis con Modo "Semántica (casi repetidas)" y, si falla, llaman a una tarjeta de Inferencia de modelos API de Claude con sus valores por defecto.

Cuesta unos 24 930 $ al mes: unos 24 247 $ por los tokens del modelo, 489 $ por la CDN, 140 $ por los Servidores de aplicaciones, 30 $ por el limitador y 24 $ por la caché. En un día normal la caché semántica responde la mayoría de las casi repetidas, así que unas 6 preguntas por segundo llegan al modelo, unos 170 000 tokens por minuto, el 42 % del límite. El p95 es de unos 25 ms, porque alrededor del 94 % de las peticiones son cargas del script que responde la CDN; no hay errores.

Cada cambio respecto a un valor por defecto tiene un motivo:
- **El Límite de 4 por segundo del limitador** es por clave de sitio. El sitio real con más tráfico envía unas 2 preguntas por segundo en el pico y 3 en la hora de más tráfico, así que 4 nunca rechaza a sus visitantes; los demás sitios envían unas pocas preguntas por minuto cada uno. Una clave que inunda recibe 4 por segundo, más o menos una décima parte de lo que aguanta el modelo.
- **La Ráfaga de 40** deja pasar las ráfagas cortas de un sitio real (diez segundos al límite) sin dejar que un script gaste más que eso.
- **El Modo "Semántica (casi repetidas)" de la caché**: entre 1000 sitios hay unas 200 000 redacciones, y la misma pregunta casi nunca se escribe igual dos veces. Con el Modo "Claves exactas" el mismo diseño cuesta unos 57 811 $, porque casi todas las preguntas van al modelo: por encima del presupuesto, con unos 397 000 tokens por minuto en un día normal, justo en el límite.

En la prueba de la inundación el limitador rechaza todas menos 4 de las 30 preguntas por segundo del script, y rechazar abuso no es un error. El modelo recibe unas 10 preguntas por segundo, unos 290 000 tokens por minuto, el 72 % del límite, y la prueba termina sin errores y con un p95 de unos 44 ms. En la hora de más tráfico llegan al modelo unas 8 preguntas por segundo, unos 236 000 tokens por minuto, sin errores.

El reto de coste no encontró ningún diseño al 80 % de este coste o menos: los tokens del modelo son más o menos el 97 % de la factura, y la parte de las preguntas que puede responder una caché la fija el tráfico.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño sin el limitador: CDN, Servidores de aplicaciones, caché semántica y modelo. Cuesta unos 24 900 $ y pasa "Un día normal" sin errores, porque en un día normal el script envía solo media pregunta por segundo.

Cuando el script inunda el widget de un sitio, sus 30 preguntas por segundo llegan a los Servidores de aplicaciones, fallan en la caché y van al modelo. Al modelo se le piden unas 22 preguntas por segundo, unos 625 000 tokens por minuto, frente a un límite de 400 000. El bucket guarda la asignación de un minuto, así que los primeros segundos pasan; después las llamadas empiezan a recibir 429, y fallan para todos los sitios, no solo para el inundado. La prueba termina con alrededor del 6,2 % de todas las peticiones fallidas (casi todas preguntas, porque las cargas del script nunca tocan el modelo) y un p95 de unos 1994 ms, por encima de su límite del 2 %.

La hora de más tráfico no lo detecta: 1,5 veces los visitantes reales siguen cabiendo bajo el límite del modelo. La lección va del tráfico de un sitio, no del total.

La idea es esta: cuando muchos clientes comparten una cuenta de un proveedor, el límite del proveedor es un recurso compartido, y tu diseño es el único lugar que sabe a qué cliente pertenece una llamada. Da a cada clave de cliente su propia asignación delante de la llamada cara, por encima de tu mayor cliente honesto, para que un cliente solo pueda gastar su parte.

## Compromisos

- **Un límite más estricto** de 1 por segundo con una Ráfaga de 10 sigue pasando todas las pruebas aquí, pero rechaza unas tres de cada diez preguntas de los visitantes reales del sitio con más tráfico: alrededor del 0,29 % de todas las peticiones en un día normal, y del 0,57 % en la hora de más tráfico. Son clientes reales. Dimensiona el límite a partir de tu mayor sitio honesto y añade margen.
- **La CDN.** Sin ella, los clientes leen el script directamente de S3. El simulador sigue pasando, por unos 24 637 $ (aquí las peticiones a S3 cuestan menos que las de la CDN), pero cada carga del script tarda entonces unos 50 ms en S3 en lugar de unos 2 ms en la CDN, y sale de un solo lugar: el p95 pasa de 25 ms a 155 ms. En una página real el widget aparecería más tarde, y la petición de cada visitante cruzaría internet hasta tu bucket.
- **Un límite de tokens en lugar de uno de peticiones.** La Cuenta del limitador puede ser "Tokens (prompt + respuesta)", que cobra a cada pregunta sus tokens. Aquí todos los sitios hacen preguntas parecidas, así que un límite de peticiones es más sencillo y basta.

## Lo que el simulador deja fuera

El simulador no modela la calidad de las respuestas ni el contenido de las preguntas frecuentes de un sitio, y no comprueba que una respuesta en caché pertenezca al sitio que pregunta: una caché semántica real tiene que mantener separadas las respuestas de cada sitio (la clave del sitio va en la clave de la caché). Cada clave de sitio tiene su propio bucket del tamaño indicado; los productos reales suelen vender planes con asignaciones distintas. El script abusivo lo declara el tráfico; en la vida real también mirarías señales como la dirección de origen o la falta de una vista de página antes de la pregunta. Las cargas del script se cuentan por petición, no por byte. Los precios son los precios didácticos del registro para un modelo alojado de la clase Sonnet.

## Para probar

- Quita el limitador y ejecuta la prueba de la inundación. Mira cómo aparecen los errores en las preguntas de todos los sitios, no solo en el inundado.
- Pon el Modo de la caché en "Claves exactas" y ejecuta "Un día normal". Compara el coste del modelo con el presupuesto.
- Pon el Límite del limitador en 1 por segundo y ejecuta la hora de más tráfico. Mira qué peticiones se rechazan.
