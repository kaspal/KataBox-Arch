# Solución comentada

## Adónde va la carga
A 12 000 peticiones por segundo, unas 10 200 son visitas a perfiles, 960 son peticiones de sugerencias y 840 son seguimientos. Las visitas a perfiles son el grueso, y se concentran mucho en unos pocos miembros famosos. Las sugerencias son pocas, pero cada una es una pregunta grande: unas 3660 relaciones de seguimiento que mirar.

Lo que cuesta esa pregunta depende del almacén:
- **SQL:** el self-join lee unos 384 KB, así que una sugerencia le cuesta a la base de datos unos 5 × (1 + 384 / 64) = 35 ms de mediana. A 960 por segundo, eso mantiene ocupadas unas 34 de las 100 conexiones de PostgreSQL.
- **Base de datos de grafos:** Neo4j recorre las 3660 relaciones a 500 por milisegundo, más 1 ms: unos 8,3 ms. A 960 por segundo, son unos 8 de sus huecos.

«Las sugerencias pasan a la pantalla de inicio» multiplica las peticiones de sugerencias por 4, hasta 3840 por segundo. En SQL eso es trabajo para unas 134 conexiones con solo 100 conexiones. En la base de datos de grafos son unos 32 huecos. «Llega una celebridad» triplica todo el tráfico durante 30 segundos, hasta 36 000 peticiones por segundo, y afila la popularidad hasta un Zipf de 1,4: la mayoría de las visitas a perfiles son para una o dos personas.

## El diseño de referencia
Un AWS ALB manda a los miembros a 8 Go App Servers. Los perfiles y su número de seguidores se leen a través de una Redis Cache (cache-aside) delante de una Base de datos de grafos Neo4j con 2 instancias, que guarda los miembros, sus perfiles y sus seguimientos. Un seguimiento se escribe en Neo4j, y luego el perfil del miembro seguido con su número nuevo se escribe en Redis (write-through). Las sugerencias van directamente a Neo4j.

Cuesta unos 977 $ al mes: 560 $ los App Servers, 368 $ Neo4j, 25 $ el ALB y 24 $ Redis. Dos propiedades cambian respecto a sus valores por defecto:
- **Neo4j tiene 2 instancias, no 1.** Una instancia ejecuta 32 consultas a la vez. La prueba de la pantalla de inicio necesita unos 32 huecos solo para las sugerencias en la mediana, y más en sus momentos más lentos. Con 1 instancia, incluso con Redis delante, esa prueba falla con alrededor de un 11,4 % de errores.
- **8 App Servers, no 2.** Cada App Server ocupa un hueco mientras dura su llamada, y la prueba de la celebridad triplica el tráfico. Con 8 se quedan por debajo del 40 % de ocupación ahí.

Redis mantiene sus 2 GB por defecto, espacio para alrededor de un millón de perfiles de 2 KB: todos los miembros famosos y muchos más.

En «Una tarde normal» el p95 es de unos 21,8 ms; los App Servers están ocupados alrededor de un 20 %, Redis alrededor de un 12 % y Neo4j alrededor de un 21 %. «Las sugerencias pasan a la pantalla de inicio» sube Neo4j a alrededor de un 68 % de ocupación, con un p95 de unos 27,7 ms y sin errores. «Llega una celebridad» tiene un p95 de unos 21,4 ms y ningún error: Redis sube a alrededor de un 24 % de ocupación y responde las visitas al perfil de la celebridad, así que Neo4j se queda en alrededor de un 35 %.

La caché es lo que hace que basten 2 instancias de Neo4j. Sin Redis, las mismas 2 instancias fallan «Llega una celebridad» con alrededor de un 8,4 % de errores, porque cada visita a un perfil llega al grafo. Una tercera instancia la superaría, pero entonces el diseño cuesta unos 1137 $ al mes; Redis cuesta 24 $.

Para el reto de coste, un diseño de prueba se queda en el 77 % del coste de la referencia, por debajo del objetivo del 80 %. Mantiene la misma forma con 5 App Servers y un Redis de 0,5 GB.

## Por qué falla el primer intento
Un primer intento habitual mantiene el mismo ALB, los 8 App Servers y Redis, pero guarda todo en una sola base de datos PostgreSQL y responde las sugerencias con el self-join. Cuesta unos 869 $ al mes y supera «Una tarde normal» con un p95 de unos 40,3 ms, pero PostgreSQL ya está ocupada alrededor de un 59 %, casi todo por las sugerencias.

«Las sugerencias pasan a la pantalla de inicio» lo rompe. Cuatro veces más sugerencias son más trabajo de joins del que pueden hacer 100 conexiones. PostgreSQL trabaja al 100 % de ocupación, su cola se desborda, los App Servers se llenan esperándola y falla alrededor del 46,2 % de las peticiones, con un p95 de unos 712 ms. «Llega una celebridad» también lo rompe, con alrededor de un 23,5 % de errores: el triple de tráfico es el triple de joins.

La idea: elige el almacén cuya forma de acceso encaja con la pregunta. «¿A quién siguen las personas a las que sigo?» es un recorrido por relaciones. Una base de datos de grafos guarda esas relaciones para poder recorrerlas, mientras que SQL las reconstruye con un join cada vez. Y elijas el almacén que elijas, las visitas a unos pocos perfiles famosos van en una caché.

## Lo que el simulador deja fuera
Aquí cada miembro sigue a unas 60 cuentas; en la realidad el número de seguimientos varía mucho, y una consulta de sugerencias suele muestrearlos o limitarlos. Las sugerencias a menudo se calculan de antemano en segundo plano y se cachean; aquí se calculan en cada petición. Un almacén con 50 millones de miembros estaría particionado, y esta tarjeta de grafos no lo modela. En «Llega una celebridad» la pestaña de Métricas muestra alrededor de un 9,5 % de lecturas obsoletas: visitas a perfiles que leen el número de seguidores de la celebridad en el momento entre el commit de un seguimiento y su escritura en Redis. El problema no las limita, porque un número de seguidores que va un momento por detrás no hace ningún daño.

## Para probar
- Quita Redis de la referencia y ejecuta «Llega una celebridad». Luego añade instancias de Neo4j hasta que pase, y compara el coste.
- Baja Neo4j a 1 instancia y ejecuta «Las sugerencias pasan a la pantalla de inicio».
- En el primer intento, añade shards o réplicas de lectura de PostgreSQL hasta que la prueba de la pantalla de inicio pase. Compara la factura con la de la base de datos de grafos.
