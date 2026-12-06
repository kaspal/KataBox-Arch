# Solución comentada

## Adónde va la carga

De día, el almacén hace una sola cosa: gráficos de tendencia. Cada gráfico lee 1,5 GB, se organice como se organice la tabla, así que tarda 0,3 s de sobrecarga + 1,5 s de escaneo + 12 archivos de 128 MB × 20 ms ÷ 8 ≈ 1,83 s. Un gráfico por segundo lleva 1,5 GB por segundo a un almacén cuyas tres instancias escanean 3 GB por segundo entre todas: la mitad de su velocidad de escaneo.

La tarea de retención añade un borrado por segundo. Un borrado necesita un día de su tabla, 0,4 GB. Cuánto lee depende de cómo esté organizada la tabla:
- **Particionada por día**, las filas de cada día están en archivos propios. El borrado lee los archivos de ese día y nada más: 0,3 s + 0,4 s + unos 3 archivos ≈ 0,71 s, y 0,4 GB. La tarea lleva entonces 1,5 + 0,4 = 1,9 GB por segundo, por debajo de los 3 GB que escanean las instancias.
- **Sin particionar**, las filas de los 90 días están mezcladas en todos los archivos. Cualquier archivo puede tener una fila que hay que quitar, así que el borrado lee, y reescribe, la tabla entera: 36 GB. Un borrado por segundo lleva 36 GB por segundo, doce veces lo que escanean las instancias.

Las instancias comparten su velocidad de escaneo, así que cada GB que lee un borrado es un GB detrás del que hacen cola los gráficos. Por eso los borrados rompen los gráficos, no solo a sí mismos.

## El diseño de referencia

El Cliente de los analistas llama a un Servidor de aplicaciones Go, que consulta un Almacén de datos Snowflake con 3 instancias. Snowflake lee las tablas Apache Iceberg por una conexión de Consulta, con Particionado Por día, Compactación Diaria (la de por defecto, archivos de 128 MB) y Datos guardados 7,2 TB. Para la tarea de retención, Airflow publica las tareas de borrado en una Cola Amazon SQS, y 2 Workers Celery (los de por defecto, 16 huecos) las recogen y mandan cada borrado al mismo Snowflake.

Cuesta unos 4850 $ al mes: 4380 $ de Snowflake (1460 $ por instancia), 170 $ de las tablas guardadas (7,2 TB a 0,023 $ por GB al mes), 140 $ de los Servidores de aplicaciones, 140 $ de los Workers y 20 $ de Airflow. SQS no cuesta nada en un día de trabajo: no se encola ninguna tarea.

«Un día de trabajo» tiene un p95 de unos 1,84 s y ningún error. «La tarea nocturna de retención» tiene un p95 de unos 2,03 s y ningún error: los borrados tardan menos de un segundo cada uno, los Workers están ocupados un 6 % más o menos, y los gráficos apenas lo notan.

Hacen falta tres instancias solo para los gráficos. Con 2, el día de trabajo ya falla: 1,5 GB por segundo contra 2 GB por segundo deja ráfagas de gráficos esperando más allá del tiempo límite de 5 s, con un 5,3 % de errores y un p95 de unos 3,9 s.

El Particionado Por hora da los mismos resultados aquí: un borrado de un día lee un día de las dos maneras.

Para el reto de coste, un diseño de prueba cuesta unos 1060 $, el 22 % de la referencia. Mantiene las particiones por día y la forma, cambia Snowflake por 3 instancias de ClickHouse (250 $ cada una en vez de 1460 $), y usa un Servidor de aplicaciones, un Worker y un planificador Temporal. Aquí ClickHouse escanea al mismo 1 GB/s por instancia, así que el mismo tamaño sirve a menor precio. Lo que le permite pasar son las particiones: el reto va de coste, la lección va de la organización de la tabla.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño con la tabla en Particionado Ninguno. Cuesta los mismos 4850 $ y supera «Un día de trabajo» exactamente igual que la referencia (p95 de unos 1,84 s): los gráficos leen los 90 días de todas formas, así que nada en un día normal dice que la organización esté mal.

La tarea de retención lo dice. Cada borrado lee la tabla entera de 36 GB, y llega uno cada segundo: el almacén se retrasa unos 34,5 GB más cada segundo (36 + 1,5 − 3). En pocos segundos, cada gráfico tiene minutos de escaneo por delante, y el Cliente se rinde a los 5 s. Falla un 90,4 % de las peticiones, con un p95 de unos 109 s. Los Workers están ocupados un 91 %, reteniendo sus huecos mientras los borrados avanzan a paso de tortuga por un atasco que no para de crecer.

Más instancias no lo arreglan. Con 12 instancias (unos 17 990 $ al mes, más del doble del presupuesto), sigue fallando un 72,9 % de las peticiones durante la tarea: solo los borrados necesitarían unas 36 instancias para no quedarse atrás, antes de que se ejecute ningún gráfico.

La idea es esta: una política de retención es un borrado que ejecutas cada noche, así que organiza la tabla para él. Particiona por la columna por la que la política hace caducar los datos, aquí el día del evento, y caducar datos viejos pasa a ser eliminar particiones viejas. Sin particiones, borrar un día viejo significa reescribir todos los días.

## Lo que el simulador deja fuera

En Iceberg o Delta reales, un borrado cuyo filtro coincide con particiones enteras es un cambio de metadatos: la tabla deja de listar esos archivos y no se lee nada. Aquí el borrado sigue leyendo su día una vez, lo que es conservador. Los archivos siguen en el almacenamiento de objetos hasta que una tarea de caducidad de snapshots los quita; esa tarea, y el espacio que libera, no se simulan, así que los Datos guardados se quedan en 7,2 TB. Las tablas reales tienen tamaños distintos, y los 200 borrados de la tarea llegan en el orden en que Airflow los mande; aquí todas las tablas tienen el mismo tamaño, y una prueba simula 90 segundos de la tarea a un borrado por segundo. Snowflake cobra los segundos que está ocupado, alargados por su tiempo de suspensión automática; los gráficos lo mantienen ocupado todo el día, así que cada instancia cobra el mes entero. El precio de ClickHouse es un precio didáctico, y el simulador trata sus escaneos como los de Snowflake.

## Cosas que probar

- Vuelve a poner el Particionado en Ninguno y ejecuta «Un día de trabajo»: lo supera. Nada te avisa hasta la noche.
- Dale al diseño sin particiones 12 instancias de Snowflake y vuelve a ejecutar la tarea de retención. Compara su coste con el de la referencia.
- Pon Snowflake en 2 instancias en la referencia y ejecuta «Un día de trabajo».
