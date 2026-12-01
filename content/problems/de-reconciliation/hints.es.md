## 1

Busca el camino crítico del trabajo. Termina cuando termina su última tarea, y una tarea son unos 391 segundos-ejecutor por sí sola. En una noche normal eso cabe en 720 s. ¿Cuánto dura la ventana cuando el fichero llega cuatro horas tarde, y cuántos nodos harían falta para que esa tarea quepa en ella?

## 2

Ningún número de nodos acorta una sola tarea: la tarea del comercio grande corre en un ejecutor sea cual sea el tamaño del clúster, así que un clúster mayor pasa casi todo el tiempo ocioso mientras ella termina. Divídela. "Salting (dividir tareas calientes)" corta cada una de las tareas más grandes en piezas iguales en ejecutores distintos. Cuando ninguna tarea dura más de unas decenas de segundos, el trabajo tarda más o menos su trabajo total dividido entre los ejecutores, y el tamaño del clúster vuelve a importar.

## 3

Una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 8 instancias (32 ejecutores) y "Salting (dividir tareas calientes)" en 16, conectada con Query a una tarjeta de Almacenamiento de objetos Amazon S3 y con Query a una tarjeta de Almacén de datos Snowflake. Termina en unos 150 s.
