# Políticas de retención y borrado

## El producto

Los eventos de tu producto llegan a un lago: 200 tablas Apache Iceberg en almacenamiento de objetos, una por tipo de evento (páginas vistas, altas, pagos, etc.). Cada tabla crece unos 0,4 GB al día. La política de datos de la empresa guarda los eventos en bruto 90 días y luego los borra, así que cada tabla guarda unos 36 GB, 7,2 TB en total. Un almacén Snowflake lee las tablas donde están. Durante todo el día, los analistas y los paneles internos del producto abren gráficos de tendencia de 90 días.

Cada noche, una tarea de retención borra, en todas las tablas, el día que acaba de cumplir 91 días. Airflow encola una tarea de borrado por tabla, y unos workers mandan cada borrado al almacén. Los gráficos siguen funcionando mientras tanto: los paneles se refrescan y hay analistas trabajando en otras zonas horarias.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1 gráfico/s, más 1 borrado/s durante la tarea de retención |
| Latencia p95 | 5 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 7000 $ al mes |

El presupuesto se comprueba con el coste de «Un día de trabajo», como si su pico durara todo el mes.

## El tráfico

- **Abrir un gráfico de tendencia de 90 días**. El Cliente de los analistas llama a tu Servidor de aplicaciones, que manda la consulta a un Almacén de datos. El almacén lee la Tabla lakehouse a la que está conectado con una conexión de Consulta. Un gráfico lee unas pocas columnas de una tabla a lo largo de los 90 días: 1,5 GB, se organice como se organice la tabla.
- **Borrar el día más viejo de una tabla** (solo durante la tarea de retención, uno por segundo). Un Planificador publica la tarea en una Cola, y un Worker la recoge y manda el borrado al mismo Almacén de datos. El borrado quita un día de los 90 de la tabla: 0,4 GB de filas enteras. Su latencia se mide hasta que termina: desde que la tarea entra en la cola hasta que el borrado está hecho.

El tiempo de una consulta en el almacén es su Sobrecarga por consulta (300 ms) + los datos que escanea ÷ su Velocidad de escaneo por consulta (1 GB/s) + 20 ms por cada archivo que abre, 8 archivos a la vez. Las instancias del almacén comparten su velocidad de escaneo: tres instancias escanean 3 GB por segundo entre todas, se ejecute lo que se ejecute, y una consulta sola nunca escanea más rápido que el 1 GB/s de una instancia. Mientras se ejecuta, una consulta ocupa uno de los huecos del almacén (Instancias × Concurrencia por instancia). La página del gráfico espera 5 s (el Tiempo límite por defecto del Cliente); pasado ese tiempo, el gráfico falla.

Un borrado en una tabla del lago reescribe los archivos que guardan las filas que quita. Qué archivos son depende de cómo esté organizada la tabla.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día de trabajo**: los gráficos descritos arriba, en su pico, durante 90 segundos. La tarea de retención no se ejecuta de día.

Hay una prueba oculta más, de la que solo ves el nombre: **La tarea nocturna de retención**. Simula 90 segundos de la tarea. Tu diseño tiene que superar las dos.
