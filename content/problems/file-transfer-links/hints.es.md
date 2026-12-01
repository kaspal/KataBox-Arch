## 1

Las descargas y las subidas ya se saltan tus servidores. ¿Qué petición sigue haciendo esperar segundos a la app, y qué hace la app con sus otras peticiones mientras espera?

## 2

Cada petición que espera al analizador ocupa uno de los huecos de la app. Si el analizador se vuelve más lento, el mismo tráfico necesita más huecos, y de todos modos el navegador se rinde a los 5 segundos. Deja que la app registre la subida y responda enseguida, y que otra cosa espere al analizador.

## 3

Haz que la API de enlaces publique un trabajo de análisis en una cola SQS después de registrar la subida. Consúmelo con workers de análisis Celery (3 instancias, concurrencia 64) que llamen al analizador y después marquen el enlace como activo en PostgreSQL. Mantén el Cliente conectado directamente a S3 para las partes de archivo.
