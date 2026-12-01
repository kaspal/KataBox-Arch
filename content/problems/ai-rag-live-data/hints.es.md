## 1

¿Qué antigüedad tiene un cambio cuando llega al índice? Si el catálogo se vuelve a procesar en un lote una vez por noche, un precio cambiado a las 9 de la mañana está mal en todas las respuestas hasta la mañana siguiente. ¿Qué tiene que pasarle a cada cambio, uno a uno, para que aparezca en las respuestas en pocos segundos?

## 2

Deja que el stream de cambios de la base de datos mueva el índice: un worker consume cada cambio confirmado, genera el embedding del producto y escribe el vector. Después dimensiona ese camino para el minuto de más trabajo, no para la media. Un Stream entrega un mensaje por partición a la vez, y cada cambio ocupa a un Worker unos 0,2 s, así que las particiones limitan cuántos cambios por segundo puedes procesar. Seis veces los cambios necesitan varias veces las particiones.

## 3

Conecta el catálogo PostgreSQL a un Stream Apache Kafka con 48 particiones, consumido por un Worker Celery con Concurrencia por instancia 32 que llama a la tarjeta de embeddings NVIDIA Triton (Tipo de modelo "Embeddings") y escribe en una tarjeta vectorial Qdrant (Vectores (millones) 2). Los Servidores de aplicaciones (Go, 2 instancias) llaman a la misma tarjeta de embeddings, a la tarjeta vectorial y a una tarjeta de API de Claude para las preguntas.
