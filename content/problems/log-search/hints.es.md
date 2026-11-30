## 1

Ejecuta «Todo el mundo busca a la vez» y mira lo ocupada que está la tarjeta Search. La indexación y las búsquedas comparten los mismos shards. ¿Qué pasa con ese número un día en que además los logs se triplican?

## 2

El stream puede guardar una cola pendiente, pero una cola pendiente es justo lo que este producto no se puede permitir: un lote esperando en el stream es una línea que nadie puede encontrar. El índice tiene que seguir el ritmo del minuto más ocupado, no del medio. Un shard de Elasticsearch atiende unas 650 operaciones por segundo (13 servidores a unos 20 ms cada una), así que cuenta las escrituras y las búsquedas del peor momento y divide. Las réplicas quitan búsquedas al primario pero nunca escrituras, así que no ayudan a indexar.

## 3

Dale 6 shards a la tarjeta Elasticsearch. Mantén el stream lo bastante ancho para alimentarlos: un stream Kafka con 128 particiones, y 4 instancias Celery de Indexer con Concurrency per instance 32 (128 huecos) y un tiempo de servicio de 5 ms. El Collector y la Search API pueden ser las 2 instancias Go por defecto cada uno, detrás de un AWS ALB.
