## 1

Suma la noche. 600 ficheros, unos 2 s de trabajo cada uno, más la sobrecarga y la subida de cada fichero: hechos uno detrás de otro, ya son la mayor parte de los 30 minutos. Ahora imagina una noche en la que cada subida tarda 2 s más. ¿Cuántas veces paga el script esos 2 s, y cómo deja eso el plazo?

## 2

Los ficheros de los socios no dependen unos de otros: se puede generar un fichero mientras otro se sube. Un trabajo de Cómputo por lotes divide el trabajo en tareas y ejecuta a la vez tantas como ejecutores tiene, así que el tiempo es más o menos el trabajo total dividido entre los ejecutores. Un nodo ya tiene 4 vCPU; el script usa una.

## 3

Un Planificador Airflow conectado con HTTP a una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 1 instancia y 4 ejecutores por nodo (el valor por defecto), conectada con Query a una tarjeta de Almacenamiento de objetos Amazon S3.
