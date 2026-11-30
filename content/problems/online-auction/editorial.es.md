# Solución comentada

## Adónde va la carga

A 3000 peticiones por segundo, 1800 son visitas a páginas y 1200 son pujas. Cada puja es una lectura y una escritura en la base de datos. El 20 % de las pujas, 240 por segundo, cae en 50 subastas en sus últimos segundos: unas 5 por segundo en cada una. Entre la lectura y la escritura de una puja hay un viaje de ida y vuelta del App Server, y a ese ritmo dos pujas por la misma subasta caen a menudo en el mismo hueco.

Los envíos son el flujo más grande. 300 000 pujadores reciben cada uno una nueva puja máxima de media cada 5 segundos: 60 000 mensajes por segundo. Una instancia de Socket.IO mantiene hasta 100 000 conexiones y envía 50 000 mensajes por segundo, así que en una tarde normal 4 instancias hacen los dos trabajos con margen.

"Los últimos segundos de las grandes subastas" multiplica todo por 5 durante 20 segundos, a partir del segundo 20: 15 000 peticiones, 6000 pujas y 300 000 envíos por segundo. Las conexiones no cambian; los mensajes que llevan, sí.

## El diseño de referencia

Un AWS ALB envía las visitas y las pujas a 6 Go App Servers, y las conexiones WebSocket al Bid Push Gateway, 9 instancias de Socket.IO. Las visitas pasan en modo cache-aside por una Redis Cache, con sus valores por defecto, hacia la base PostgreSQL Auctions DB. Las pujas van a PostgreSQL, con "Escrituras condicionales (comprobar y escribir en un paso)" activado. Cuesta unos 1359 $ al mes: 630 $ del gateway de envío, 420 $ de los App Servers, 260 $ de PostgreSQL, 25 $ del ALB y 24 $ de Redis.

Cada elección responde a una parte del cierre:
- **La puja es un único paso atómico.** Con escrituras condicionales, una puja es `UPDATE auctions SET top_bid = ?, leader = ? WHERE id = ? AND top_bid < ?`. La base de datos compara y escribe en el mismo paso, así que cuando dos pujas compiten, se guarda la más alta y al otro pujador se le dice al momento que lo han superado.
- **Los gateways se dimensionan para la ráfaga.** 9 instancias envían 450 000 mensajes por segundo, así que los 300 000 por segundo del cierre las tienen ocupadas unos dos tercios. Para mantener 300 000 conexiones bastarían 3.
- **La caché se lleva las visitas.** Sin ella, las visitas extra del cierre van a PostgreSQL junto con las pujas, y los App Servers se llenan esperando: la referencia sin su caché falla la prueba del cierre con alrededor de un 18 % de errores.

En "Una tarde con mucho movimiento" el p95 es de alrededor de 1 ms, sin errores: casi todo lo que se mide es un envío, y los envíos salen en cuanto llegan. A lo largo de la ejecución los App Servers están ocupados alrededor de un 11 % y PostgreSQL alrededor de un 18 %. En "Los últimos segundos de las grandes subastas" el p95 se queda en alrededor de 1 ms, sin errores y sin conflictos; las medias de la ejecución son de alrededor del 25 % y el 41 %.

Una visita puede mostrar una puja máxima que ya es vieja: alrededor del 21 % de las lecturas en "Una tarde con mucho movimiento" salen de una copia en caché anterior a la última puja de la subasta. No pasa nada. La página es un punto de partida; el envío trae el precio en directo, y la escritura condicional decide quién va ganando.

Para el reto de coste, un diseño de prueba se queda en el 68 % del coste de la referencia, por debajo del objetivo del 70 %. Mantiene las escrituras condicionales y la caché, con 4 App Servers, Aurora PostgreSQL en lugar de PostgreSQL, una Redis de 0,5 GB y 6 instancias del gateway de envío: justo los 300 000 mensajes por segundo del cierre, sin nada de margen.

## Por qué falla el primer intento

Un primer intento habitual tiene el mismo ALB, los mismos App Servers, la caché y PostgreSQL, sin escrituras condicionales, y un gateway de envío de 4 instancias de Socket.IO: suficiente para las conexiones y para los envíos de una tarde normal. Cuesta unos 1009 $ al mes y supera "Una tarde con mucho movimiento" con un p95 de alrededor de 1 ms. Ya hay carreras: en esa ejecución hay unos 942 conflictos, pero esa prueba no los juzga.

"Los últimos segundos de las grandes subastas" lo rompe dos veces. Las pujas compiten en las subastas que cierran: unos 7458 conflictos, cada uno dos pujadores a los que se les dice que van ganando, o una puja más alta perdida bajo una más baja. Y 4 instancias envían 200 000 mensajes por segundo mientras llegan 300 000: las nuevas pujas máximas hacen cola en los gateways durante toda la ráfaga y no se vacían hasta unos 13 segundos después de que termine. El p95 llega a unos 9,3 s, así que los pujadores se enteran de que los han superado cuando la subasta ya ha cerrado.

La idea es esta: el cierre de una subasta es una carrera y una difusión en el mismo momento. Deja que la base de datos decida la carrera en un único paso condicional, y dimensiona los gateways de envío para los mensajes del segundo más ajetreado, no para las conexiones de uno normal.

## Lo que el simulador deja fuera

El simulador envía a un ritmo fijo por pujador; no ata cada envío a la puja que lo causó, ni envía cada mensaje solo a quienes siguen esa subasta. Los sitios de subastas reales también alargan una subasta un minuto o dos cuando llega una puja en sus últimos segundos, lo que reparte la carrera final. Un bloqueo de fila de PostgreSQL haría además que las pujas de una subasta hicieran cola unas detrás de otras; aquí esa serialización no cuesta tiempo extra.

## Para probar

- Desactiva "Escrituras condicionales (comprobar y escribir en un paso)" en la referencia y ejecuta la prueba del cierre. Cuenta los conflictos.
- Baja el gateway de envío a 5 instancias y ejecuta la prueba del cierre. Mira el p95.
- Quita la Redis Cache de la referencia y ejecuta la prueba del cierre. Mira los App Servers.
