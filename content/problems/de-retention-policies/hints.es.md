## 1

Un borrado necesita un día de su tabla, 0,4 GB. Si nada en la tabla dice dónde empieza un día, ¿qué archivos pueden tener filas de ese día, y cuánto tiene que leer el almacén para encontrarlas? Durante la tarea llega un borrado cada segundo, y las instancias escanean 3 GB por segundo entre todas.

## 2

Las instancias comparten una sola velocidad de escaneo, así que cada GB que lee un borrado es un GB detrás del que esperan los gráficos. Organiza la tabla para que las filas de cada día estén en archivos propios. Así quitar un día solo toca los archivos de ese día, y los gráficos apenas notan la tarea.

## 3

Mantén la forma: Cliente → Servidor de aplicaciones Go → Snowflake con 3 instancias → Apache Iceberg, y Airflow → Amazon SQS → Workers Celery → el mismo Snowflake. Pon el Particionado de la tabla Iceberg en Por día y sus Datos guardados (TB) en 7,2.
