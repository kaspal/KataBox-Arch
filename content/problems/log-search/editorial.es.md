# Solución comentada

## Adónde va la carga

A 800 peticiones por segundo, 760 son lotes que indexar y 40 son búsquedas. Las dos acaban en el mismo sitio: el índice de Elasticsearch. Cada operación cae en un shard, y un shard tiene 13 servidores que tardan unos 20 ms por operación, así que un shard atiende unas 650 operaciones por segundo. La tarjeta por defecto tiene 2 shards: unas 1300 por segundo.

Eso basta para un día normal (800) e incluso para «Todo el mundo busca a la vez» (760 escrituras + 240 búsquedas = 1000). La prueba oculta es la difícil. «Un despliegue erróneo inunda los logs» mantiene las búsquedas a seis veces su ritmo habitual durante toda la prueba y, a partir del segundo 20, durante 40 s, triplica todo el tráfico: 2280 escrituras y 720 búsquedas por segundo, unas 3000 operaciones sobre el índice. Dos shards se retrasan unas 1700 operaciones cada segundo. El stream guarda los lotes sin perderlos, pero un lote esperando en el stream es una línea de log que nadie puede buscar, justo cuando todo el mundo está buscando.

Así que el índice se dimensiona para el peor minuto: 3000 ÷ 650 ≈ 4,6 shards al 100 % de ocupación. Seis shards dan 3900 por segundo, ocupados más o menos un 77 % en lo peor de la inundación.

La parte del pipeline que va antes del índice también tiene que seguir el ritmo. Un stream entrega un lote por partición cada vez, y un lote ocupa su partición unos 27 ms (el salto, los 5 ms del Indexer y la escritura). A 2280 lotes por segundo son unos 60 lotes en curso de media, y más en las ráfagas. 128 particiones, con un hueco de Indexer para cada una, dejan margen.

## El diseño de referencia

Un AWS ALB manda los lotes al Collector (2 instancias Go) y las búsquedas a la Search API (2 instancias Go). El Collector publica cada lote en un stream Kafka con 128 particiones. Cuatro instancias Celery de Indexer, cada una con 32 huecos y un tiempo de servicio de 5 ms, consumen el stream y escriben en una tarjeta Elasticsearch, el Log index, con 6 shards. La Search API consulta la misma tarjeta.

Cuesta unos 1488 $ al mes: 750 $ Elasticsearch, 280 $ los Indexers, 153 $ Kafka, 140 $ el Collector y otros 140 $ la Search API, y 25 $ el ALB. Un día normal tiene un p95 de unos 72 ms (los lotes se miden hasta que están indexados), con el índice ocupado un 25 %. «Todo el mundo busca a la vez» tiene el mismo p95, con el índice ocupado un 31 %.

«Un despliegue erróneo inunda los logs» tiene un p95 de unos 89 ms, sin errores y sin nada perdido. El índice nunca acumula cola: cada lote se puede buscar mucho antes de un segundo después de llegar, durante toda la inundación.

Propiedades que cambian respecto a su valor por defecto:
- **6 shards en Elasticsearch** (por defecto, 2). Los shards son de donde sale la capacidad de indexación. Al ajustarlo, 3 shards fallaban la prueba oculta con un p95 de unos 38,9 s y 4 shards con unos 17,6 s; 5 la superaban con unos 6,0 s, demasiado cerca del límite de 10 s. Cada shard añade 125 $ al mes.
- **128 particiones en Kafka** (por defecto, 6). Las particiones limitan cuántos lotes se están indexando a la vez. Con 64, el índice tiene sitio pero el stream no lo alimenta lo bastante rápido: el p95 de la prueba oculta sube a unos 7,7 s.
- **Indexers: 4 instancias, Concurrency per instance 32, tiempo de servicio de 5 ms** (por defecto, 2, 8 y 100 ms). Procesar un lote es rápido; casi todo el tiempo de un Indexer es esperar a Elasticsearch, así que 32 hilos por instancia caben en una máquina. 4 × 32 = 128 huecos, uno por partición.

Una réplica no es la respuesta aquí. Una segunda tarjeta Elasticsearch conectada con Replicate se lleva búsquedas, pero cada escritura sigue yendo a la primera tarjeta. Al ajustarlo, 4 shards más una réplica de 4 shards superaban la prueba oculta por muy poco (un p95 de unos 9,7 s) y costaban unos 1738 $, más que la referencia.

## Por qué falla el primer intento

El primer intento obvio es el mismo pipeline con Elasticsearch en sus 2 shards por defecto. Cuesta unos 988 $ al mes y supera las dos pruebas visibles: un p95 de unos 75 ms en un día normal y de unos 98 ms cuando todo el mundo busca, con el índice ya ocupado un 92 %.

Cuando el despliegue erróneo inunda los logs, 2 shards pueden indexar unas 1300 operaciones por segundo frente a las unas 3000 que llegan. La cola pendiente crece en decenas de miles de lotes, y todavía se está vaciando cuando termina la ejecución. El p95 llega a unos 76 segundos. Las búsquedas también lo sufren: esperan detrás de las escrituras en los mismos shards, la cola de la Search API se llena y falla un 3,1 % de todas las peticiones. El índice está ocupado un 98 %. No se pierde nada; el stream guarda cada lote. Pero para los ingenieros que intentan entender el despliegue erróneo, los logs más nuevos llegan con un minuto de retraso, y algunas de sus búsquedas fallan.

La idea es esta: en un sistema de búsqueda, indexar y consultar comparten los shards, y el minuto más ocupado es también el que tiene más búsquedas. Dimensiona los shards para las escrituras más las búsquedas de ese minuto. Un stream protege los datos, no que estén al día.

## Lo que el simulador deja fuera

Aquí cada búsqueda va a un shard. Una búsqueda de logs real pregunta a todos los shards y junta las respuestas (scatter-gather), así que más shards hacen que cada búsqueda trabaje más; el simulador no lo cobra. Las réplicas de shards de Elasticsearch dentro de una tarjeta no se simulan (la propiedad Replicas no cambia el resultado), y se deja fuera el intervalo de refresco que los índices reales esperan antes de que una escritura se pueda buscar. La retención, el volumen de logs en bytes y el tamaño del índice en disco no se miden.

## Para probar

- Vuelve a poner 2 shards y ejecuta «Todo el mundo busca a la vez». Mira lo ocupado que está el índice, y después imagina que los logs se triplican.
- Baja el stream a 64 particiones y ejecuta la prueba oculta. El índice tiene sitio de sobra; mira en cambio la cola pendiente del stream.
- Prueba 4 shards con una réplica de 4 shards, y compara su coste y el p95 de la prueba oculta con 6 shards en una sola tarjeta.
