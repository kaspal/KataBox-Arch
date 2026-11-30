# Instantáneas de conjuntos de entrenamiento

## El producto

Tu empresa entrena un modelo que predice qué clientes están a punto de darse de baja. Cada noche el equipo de aprendizaje automático lo reentrena con los últimos 90 días de eventos de clientes, y para eso necesita un conjunto de entrenamiento: una instantánea de esos 90 días, convertida en características y escrita como ficheros en el Almacenamiento de objetos. La instantánea se conserva, para que cualquier modelo se pueda rastrear después hasta exactamente los datos con los que aprendió.

Los eventos viven en una tabla de lakehouse, una tabla Apache Iceberg sobre almacenamiento de objetos que leen todos los equipos. Guarda dos años de eventos: unos 10 GB al día, 7300 GB en total, escritos en ficheros de 128 MB. Cada evento lleva la fecha en que ocurrió.

Tú llevas el trabajo de Batch Compute que construye la instantánea. Tiene que estar lista antes de que empiece el reentrenamiento nocturno. Y a veces es urgente: cuando un modelo en producción empieza a hacer malas predicciones, el equipo reentrena enseguida, y entonces necesita una instantánea nueva en 30 minutos.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| La instantánea de esta noche | lista en 2 horas desde que empieza (900 s en la simulación) |
| Una instantánea urgente | lista en 30 minutos desde que empieza (225 s en la simulación) |
| Errores | falla el 0,1 % de las tareas o menos |
| Presupuesto | 2200 $ al mes |

El tiempo en este problema está a escala: 1 segundo simulado equivale a 8 segundos reales.

## El tráfico

- **Construir el conjunto de entrenamiento con los últimos 90 días** (un trabajo). Empieza en el segundo 0 y se divide en 900 tareas del mismo tamaño, cada una con una novecentésima parte de la tabla. Cada tarea espera a un ejecutor libre y lo ocupa mientras corre: unos 2 segundos-ejecutor de trabajo de características (cada ejecución varía un poco, hasta 1,5 veces en el peor caso), más los 200 ms de arranque de la tarea, más su lectura de la Tabla lakehouse, más su escritura de los ficheros terminados en el Almacenamiento de objetos. El trabajo termina cuando termina su última tarea.

Cuánto lee una tarea depende del **Particionado** de la tabla:
- **none**: la tabla es un solo conjunto de ficheros, así que para encontrar sus 90 días una tarea lee toda su parte de la tabla, unos 8,1 GB.
- **day**: los ficheros se agrupan por fecha del evento, así que una tarea lee solo los días que necesita su consulta (al menos un día), alrededor de 1 GB de su parte.
- **hour**: los ficheros se agrupan por hora; una tarea lee solo las horas que necesita.

Una tarea lee del lago a unos 0,5 GB/s, más unos 20 ms por cada fichero que abre, 8 ficheros a la vez.

Un nodo de Batch Compute es una máquina de clase m5.xlarge con 4 vCPU, así que deja "Ejecutores por nodo" en 4: lo que dimensionas es el número de nodos. Más ejecutores por nodo se cobran como una máquina más grande, en proporción. Tareas en paralelo = nodos × ejecutores por nodo. Los nodos se cobran el mes entero, corra el trabajo o no.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **La instantánea de esta noche**: el trabajo se ejecuta una vez y tiene que terminar en 900 s.

Hay una prueba más oculta, y solo ves su nombre: **Un modelo empeora: hay que reentrenar ya, y la instantánea hace falta en 30 minutos**. Tu diseño tiene que pasar las dos.
