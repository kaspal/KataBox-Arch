## 1

Si cada consulta y cada impresión tocan la fila de la campaña en la base de datos, ¿adónde va a parar el lanzamiento de una gran marca? ¿Cambiarían más shards el shard que guarda esa única fila?

## 2

Saca el presupuesto del camino de la petición. Los servidores de anuncios solo necesitan leer un número, y eso lo puede responder una caché. El gasto puede ir a un stream, y un Stream Processor puede sumarlo por campaña en ventanas cortas de tiempo de evento y escribir lo que queda. Mantén las ventanas cortas para que el presupuesto vaya poco por detrás; deja que el gasto en app que llega tarde actualice una ventana cerrada en vez de esperarlo.

## 3

6 servidores de anuncios Go leen una Dragonfly Cache (TTL de 86 400 s) y publican el gasto en un stream Kafka. Un Stream Processor Flink (2 instancias) lo consume con ventanas fijas de 1 s, una marca de agua de 1 s y un retraso permitido de 60 s, y escribe en la misma caché.
