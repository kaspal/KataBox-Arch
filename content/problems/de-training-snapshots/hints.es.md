## 1

El conjunto de entrenamiento necesita 90 días. La tabla guarda 730. Con el particionado por defecto de la tabla, ¿cuánto lee cada tarea para encontrar esos 90 días, y cuánto tarda a 0,5 GB/s?

## 2

Particiona la tabla por día: así una tarea lee solo su parte de los 90 días, alrededor de 1 GB en vez de 8,1 GB. Suma el tiempo de una tarea (2 s de trabajo, 0,2 s de arranque, su lectura, una escritura corta) y multiplícalo por 900 tareas: son los segundos-ejecutor que necesita el trabajo. Divídelos entre los 225 s que permite la instantánea urgente, y deja margen.

## 3

Pon el Particionado de la Tabla lakehouse Iceberg en day (y Datos guardados (TB) en 7,3). Ejecuta el trabajo en una tarjeta de Batch Compute Spark on EMR con 8 nodos de 4 ejecutores (32 ejecutores), que lee la tabla y escribe los ficheros de la instantánea en una tarjeta de Almacenamiento de objetos S3.
