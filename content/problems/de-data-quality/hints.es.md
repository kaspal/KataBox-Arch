## 1

Los controles miran un día, pero ¿cuánto de la tabla lee de verdad cada tarea? Calcula lo que lee el trabajo con la tabla tal como está, y cuánto tiempo ocupa una tarea su ejecutor para ello.

## 2

Con Particionado `none`, cada tarea lee su parte de 1/200 del año entero: 4380 GB ÷ 200 ≈ 22 GB, unos 44 s a 0,5 GB por segundo, para 2 s de controles. En 16 ejecutores el trabajo tarda entonces unos 10 minutos: dentro de 15, no dentro de 5. Más nodos comprarían tiempo a un precio; leer menos es gratis.

## 3

Pon el Particionado de la Tabla lakehouse Apache Iceberg en `day` (y los Datos guardados en 4,4 TB). Cada tarea lee entonces 0,06 GB en vez de 22 GB. Mantén el Planificador Airflow y una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con sus 4 nodos por defecto de 4 ejecutores, conectada a la tabla con un arco Query.
