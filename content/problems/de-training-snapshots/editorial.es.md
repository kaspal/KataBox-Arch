# Editorial

## Dónde se va el tiempo

El trabajo son 900 tareas iguales, y cada una ocupa un ejecutor toda su vida: unos 2 s de trabajo de características, 0,2 s de arranque, su lectura del lago y una escritura corta en S3. El trabajo de características es fijo. La lectura es lo que decide el diseño.

El conjunto de entrenamiento necesita los últimos 90 días de una tabla que guarda 730. Con el Particionado en none (el valor por defecto), la tabla no sabe qué fichero tiene qué día, así que cada tarea lee toda su parte de la tabla, 7300 ÷ 900 ≈ 8,1 GB, y descarta los 640 días que no necesita. A 0,5 GB/s son unos 16,2 s, más unos 65 ficheros de 128 MB que abrir (unos 0,16 s, de 8 en 8). Una tarea tarda unos 18,6 s, y el trabajo unos 900 × 18,6 ≈ 16 700 segundos-ejecutor.

Con el Particionado en day, los ficheros se agrupan por fecha del evento y una tarea abre solo los 90 días que necesita: unos 8,1 × 90 ÷ 730 ≈ 1 GB, unos 2 s de lectura, y 8 ficheros. Una tarea tarda unos 4,3 s, y el trabajo unos 3900 segundos-ejecutor: cuatro veces menos, por un cambio que no cuesta nada.

Después, los nodos. 32 ejecutores convierten 3900 segundos-ejecutor en unos 120 s. Sin particionado, los mismos 32 necesitan unos 520 s: dentro de los 900 s nocturnos, muy fuera de los 225 s urgentes.

## El diseño de referencia

Una tarjeta de Batch Compute Spark on EMR con 8 nodos de 4 ejecutores (32 ejecutores) lee la Tabla lakehouse Iceberg y escribe los ficheros de la instantánea en el Almacenamiento de objetos S3. El Particionado de la tabla es day, y su valor de Datos guardados (TB) es 7,3, el tamaño real de la tabla (el valor por defecto de 10 cobraría 2,7 TB que no existen).

Cuesta unos 1584 $ al mes: 1400 $ por los 8 nodos (175 $ cada uno), 172 $ por guardar la tabla y 12 $ de S3. Los nodos se cobran el mes entero; el trabajo los usa unos minutos cada noche.

"La instantánea de esta noche" termina en unos 125 s, frente a 900 s. La prueba oculta, "Un modelo empeora: hay que reentrenar ya, y la instantánea hace falta en 30 minutos", ejecuta el mismo trabajo y también lo termina en unos 125 s, frente a 225 s.

Por qué 8 nodos: con 4 el trabajo tarda unos 246 s y no llega al plazo urgente. Con 5 tarda unos 198 s, dentro de 225 s pero con poco margen.

Por qué day y no hour: el conjunto de entrenamiento son 90 días completos, así que agrupar por hora abre los mismos ficheros. El trabajo tarda unos 125 s en los dos casos. Las particiones por hora ayudan a una consulta que necesita parte de un día.

Para el reto de coste, la búsqueda encontró un diseño que pasa todas las pruebas por unos 1058 $ (el 67 % de la referencia): la misma tabla con 5 nodos (y Cloudflare R2 para los ficheros), que termina la instantánea urgente en unos 198 s. El reto es llegar al 70 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual deja la tabla tal como se creó, sin particionado, y ejecuta el trabajo en los mismos 8 nodos. Cada noche lee la tabla entera, dos años de eventos, para quedarse con 90 días. Cuesta los mismos 1584 $ y pasa "La instantánea de esta noche": el trabajo termina en unos 540 s, dentro de los 900 s de la ventana nocturna, con los nodos ocupados en torno al 55 % durante la prueba.

La instantánea urgente falla. El trabajo es el mismo, así que sigue tardando unos 540 s, más del doble de los 225 s que puede esperar el equipo. Cada tarea pasa unos 14 de sus 16 s de lectura en días que el conjunto de entrenamiento no usa.

Más nodos son la salida cara. Con 20 nodos el trabajo termina en unos 225 s, justo en el límite, por unos 3684 $ al mes; con 24 nodos, en unos 188 s por unos 4384 $. Los dos se pasan de largo del presupuesto de 2200 $, y cada noche siguen leyendo 7300 GB para quedarse con 900.

La idea es esta: un trabajo por lotes que necesita un rango de tiempo de una tabla debería leer solo ese rango. Particiona la tabla por la columna por la que filtra el trabajo, y el trabajo lee los días que necesita en vez de copiar todo el histórico cada vez. Entonces el clúster se dimensiona para el trabajo que importa.

## Lo que el simulador deja fuera

Una tabla Iceberg real también poda con las estadísticas de cada fichero (las fechas mínima y máxima), así que incluso una tabla sin particionar escrita en orden de fecha se salta algunos ficheros; aquí una tabla sin particionar se lee entera. El viaje en el tiempo de Iceberg (leer la tabla tal como estaba en un id de instantánea), que hace reproducible un conjunto de entrenamiento sin copiarlo, no se modela; el trabajo escribe su instantánea en S3. El shuffle de Spark, el cálculo de las características y el tamaño de los ficheros de salida no se simulan: el trabajo de cada tarea son 2 segundos-ejecutor fijos. Un clúster EMR real se puede arrancar para el trabajo y apagar después, y entonces solo se cobran los minutos que corre; aquí los nodos se cobran todo el mes. El tiempo está a escala: 1 segundo simulado equivale a 8 segundos reales.

## Cosas que probar

- Pon los nodos del primer intento en 20 y ejecuta la instantánea urgente. Compara el coste con la referencia.
- En la referencia, pon el Particionado en hour. ¿Por qué no se acelera el trabajo?
- Baja la referencia a 5 nodos y luego a 4. ¿Dónde deja de caber la instantánea urgente?
