## 1

Calcula el precio de un pie de foto antes de dibujar nada. ¿Cuántos tokens envía una foto, cuántos vuelven, y cuál de los dos es casi todo el coste? Multiplica por un mes de fotos y compáralo con el presupuesto. ¿Alguien necesita esta respuesta en segundos?

## 2

La tarjeta de Inferencia de modelos tiene un "Modo de API". En tiempo real pagas el precio completo por token a cambio de una velocidad que nadie usa. En modo por lotes el precio por token es la mitad, y el trabajo que puede esperar (como un pie de foto para mañana) puede usarlo. Luego dimensiona los Workers: fotos por segundo × segundos por llamada es cuántas llamadas hay en curso, y el festivo lo duplica. Dale a la Cola reintentos suficientes para aguantar una caída de 30 segundos.

## 3

Planificador Airflow → Publish → Cola de Amazon SQS (Reintentos máximos 10), con una Cola de mensajes fallidos conectada → Consume → Workers de Celery, 2 instancias con una Concurrencia por instancia de 32. Los Workers leen la foto de Amazon S3, llaman a una tarjeta de API de Claude con el "Modo de API" en "Lotes (más barato, más lento)" y escriben el pie de foto en DynamoDB.
