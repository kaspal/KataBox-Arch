## 1

Tres tipos de memoria, tres formas de leerlos. ¿Cuál necesita una búsqueda por significado, y cuál solo una consulta por id? Después cuenta las búsquedas: en el pico, ¿cuántos recuerdos se ejecutan a la vez, y cuántos puede ejecutar un shard?

## 2

Búsquedas en curso = búsquedas por segundo × tiempo por búsqueda. En un día normal, 350 recuerdos por segundo a unos 30 ms cada uno (algo más de media) mantienen un shard ocupado alrededor del 80 %. Una rutina ejecuta varios pasos de planificación, cada uno con un recuerdo, así que a las 9:00 los recuerdos se multiplican. Repartir las memorias en más shards apenas acorta una búsqueda; lo que añade son 16 búsquedas más a la vez por shard.

## 3

Un AWS ALB delante de 2 Servidores de aplicaciones Go. Una Base de datos vectorial Qdrant con "Vectores (millones)" en 800 y 4 shards para los recuerdos. Un Almacén NoSQL DynamoDB con sus valores por defecto para los episodios, y una Caché Redis (2 GB) delante, en la que el Servidor de aplicaciones también escribe al guardar un turno.
