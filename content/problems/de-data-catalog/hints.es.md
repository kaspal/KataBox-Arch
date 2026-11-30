## 1

Una búsqueda de una palabra en mitad de una descripción no puede usar un índice normal de la base de datos. ¿Cuántas de esas búsquedas de 200 ms pueden terminar por segundo 100 conexiones a la base de datos, y cuántas llegan un lunes con mucho movimiento?

## 2

Busca donde las palabras ya están indexadas: escribe cada tabla rastreada en un Índice de búsqueda y ejecuta ahí las búsquedas, a unos 20 ms cada una. Después dimensiona los rastreadores: un rastreo ocupa un hueco del conector unos 0,3 s (la API de la fuente más la escritura), así que 25 rastreos por segundo mantienen ocupados unos 8 huecos, y cinco veces los rastreos, unos 40.

## 3

Pon un AWS ALB delante de 2 App Servers Go que buscan en un Índice de búsqueda Elasticsearch con sus valores por defecto. Un Planificador Airflow publica las tablas que hay que rastrear en una Cola RabbitMQ, consumida por Kafka Connect con 2 instancias y una concurrencia de 32 (64 huecos), que escribe en el mismo Elasticsearch.
