# Solución comentada

## Adónde va la carga

Los tres tipos de memoria se leen de tres formas distintas. Las memorias a largo plazo se encuentran por su significado: el agente no sabe qué dato necesita, así que pide las 20 memorias más cercanas a la consulta, una búsqueda vectorial. El episodio se encuentra por su id: el agente conoce la sesión, así que es una consulta por clave en un almacén NoSQL, barata y rápida. Un turno guardado es una escritura por clave en el mismo almacén, y en la caché para que la siguiente carga lo vea.

La búsqueda vectorial es la parte cara. En el pico, 350 recuerdos por segundo tardan unos 30 ms cada uno (algo más de media), así que un shard de 16 búsquedas a la vez está ocupado alrededor del 80 %. Eso pasa un día normal, con poco margen.

Repartir en shards cambia menos de lo que parece. El tiempo de una búsqueda crece con el logaritmo de los vectores por shard, y un poco con los shards cuyas respuestas combina: unos 30 ms en un shard, unos 29,5 ms en cuatro. Repartir las memorias no hace más rápida una búsqueda. Hace que se ejecuten más a la vez: 16 por shard.

La prueba oculta, "A las 9:00, las rutinas programadas planifican para todos los usuarios", duplica los recuerdos durante toda la ejecución de 90 s (cada rutina ejecuta pasos de planificación, y cada paso recuerda) y duplica todo el tráfico desde los 20 s hasta los 60 s. En lo más alto, 1400 recuerdos por segundo piden unas 50 búsquedas a la vez.

## El diseño de referencia

Un AWS ALB delante de 2 Servidores de aplicaciones Go. Los recuerdos van a una Base de datos vectorial Qdrant con "Vectores (millones)" en 800 (la cifra del enunciado) y 4 shards: 64 búsquedas a la vez. Los episodios viven en un Almacén NoSQL DynamoDB con sus valores por defecto, detrás de una Caché Redis con sus valores por defecto (2 GB); guardar un turno escribe en DynamoDB y después en la caché, así que un episodio en caché nunca es más viejo que su último turno.

Cuesta unos 1722 $ al mes: 1040 $ de los 4 shards de Qdrant (260 $ cada uno), unos 494 $ de DynamoDB (sobre todo las escrituras), 140 $ de los Servidores de aplicaciones, 25 $ del ALB y 24 $ del Redis. Un día normal tiene un p95 de unos 67,5 ms sin errores; los shards están ocupados alrededor del 20 %.

A las 9:00 los shards están ocupados alrededor del 56 % de media en la ejecución, y unas tres cuartas partes en lo más alto de la ráfaga. El p95 sube a unos 77,5 ms, sin errores.

Por qué 4 shards: 3 shards (1462 $) tienen 48 búsquedas a la vez para unas 50 en lo más alto de la ráfaga, y la cola se nota: alrededor de un 2,2 % de errores y un p95 de unos 508 ms. 8 shards (2762 $) pasan del presupuesto, y su p95 es de unos 65 ms: apenas más rápido, como dice la fórmula.

La caché es un ahorro pequeño, no la lección. Sin ella, DynamoDB sirve cada carga de episodio, y el diseño cuesta unos 1751 $ en lugar de 1722 $, con el mismo p95. Se mantiene al día con la escritura de cada turno guardado; una caché que solo se llenara con los fallos le daría al agente un episodio sin su último turno.

Para el reto de coste no hay objetivo: la mejor prueba de la búsqueda costaba el 99 % de la referencia. Los shards son la mayor parte de la factura, y tres no bastan.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño con un solo shard de Qdrant. Cuesta unos 942 $ al mes y pasa "Un día normal" con un p95 de unos 71,6 ms: el shard está ocupado alrededor del 80 %, y la cola todavía es corta.

A las 9:00 el shard recibe unas 1400 búsquedas por segundo y puede terminar unas 450. Las búsquedas hacen cola, y los Servidores de aplicaciones las esperan: cada recuerdo ocupa un hueco de Servidor de aplicaciones mientras espera, así que los huecos se llenan, y las cargas de episodios y los guardados, que nunca tocan la base de datos vectorial, fallan con ellos. La prueba termina con un 55 % de errores más o menos y un p95 de unos 1541 ms.

La idea es esta: una búsqueda vectorial cuesta mucho más que una consulta por clave, y su tiempo apenas depende de cómo repartas los datos. Lo que compran los shards son búsquedas en paralelo. Dimensiona los shards para el momento de más recuerdos, y deja las consultas por id fuera de la base de datos vectorial.

## Lo que el simulador deja fuera

La calidad del recuerdo no se simula: el simulador no sabe si las 20 memorias encontradas son las correctas, ni cuántos shards necesita un índice real para recordar bien. Todas las memorias de un usuario están en un shard; un motor real podría buscar en todos los shards y combinar. Escribir memorias a largo plazo nuevas (calcular su embedding y añadirlas al índice) no forma parte de este problema. La fórmula del tiempo de búsqueda es una decisión de modelado, como dice el enunciado. DynamoDB bajo demanda no tiene aquí más límite de capacidad que sus particiones, y el coste por millón de escrituras es el precio didáctico del registro.

## Cosas que probar

- Pon la referencia en 1, 2, 3 y 4 shards y ejecuta la prueba oculta cada vez. ¿Dónde empieza la cola?
- Ponla en 8 shards y compara el p95 de un día normal con el de 4. Después compara el coste.
- Quita la Caché Redis y compara el coste de DynamoDB.
