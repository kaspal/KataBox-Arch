# Solución comentada

## Adónde va el tiempo

Los controles en sí son pequeños: 200 tareas de 2 segundos de ejecutor, 400 segundos de ejecutor en total. En 16 ejecutores (4 nodos de 4) son unos 25 s de trabajo, más los 200 ms de sobrecarga al arrancar cada tarea.

La lectura es lo que puede ser grande. Los controles filtran por ayer, pero una tabla solo se salta lo que su organización le deja saltarse. Con Particionado `none` cada consulta lee la tabla entera: el trabajo lee los 4380 GB, repartidos entre 200 tareas, así que cada tarea lee unos 22 GB. A 0,5 GB por segundo son unos 44 s por tarea, para 2 s de controles: los ejecutores pasan el 95 % de la noche leyendo datos que nadie mira. Con Particionado `day` la tabla guarda aparte los archivos de cada día, y una consulta de un día abre solo ese día: 12 GB para el trabajo, 0,06 GB por tarea, unos 0,12 s.

El coste de un escaneo completo además crece cada día que crece la tabla. Un control que lee un día cuesta lo mismo dentro de un año; un control que lee la tabla entera es más lento cada noche.

## El diseño de referencia

Un Planificador Airflow lanza una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con sus 4 nodos por defecto de 4 ejecutores (16 tareas a la vez). La tarjeta Batch lee una Tabla lakehouse Apache Iceberg con Particionado `day` y Datos guardados 4,4 TB (lo que guarda; el valor por defecto de 10 TB cobraría datos que no tiene), y cada tarea envía sus resultados al servicio de alertas. Cuesta unos 824 $ al mes: 20 $ de Airflow, 700 $ de los 4 nodos de Spark y 104 $ de los 4,4 TB de la tabla.

En una noche normal el trabajo termina unos 33 s después de empezar, frente a un plazo de 900 s. Cuando la carga llega tarde, esos mismos 33 s caben con holgura en los 300 s que quedan. La lectura ya no es el trabajo del trabajo: lo son los controles.

Para el reto de coste, la búsqueda encontró un diseño a un 34 % del coste de la referencia (279 $): un solo nodo de Spark, con la misma tabla particionada por día. Sus 4 ejecutores tardan unos 126 s, todavía dentro de los 300 s de la noche tardía. El objetivo es el 50 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual tiene las mismas tarjetas y los mismos 4 nodos, y deja la tabla con su Particionado por defecto, `none`. Cuesta los mismos 824 $ y pasa "Una noche normal": el trabajo termina en unos 606 s, dentro de la ventana de 900 s, así que nada parece ir mal.

Cada uno de esos 606 s se va en leer. Cada tarea ocupa su ejecutor unos 44 s de escaneo y 2 s de controles, y 16 ejecutores despachan 200 tareas en unas 13 rondas. Cuando la carga llega tarde y los controles tienen 300 s, el trabajo solo va por la mitad: sigue en marcha cuando termina la prueba (veredicto "SLO incumplido"), y los informes saldrían sin controlar o tarde.

Más nodos no lo arreglan dentro del presupuesto. Con escaneos completos el trabajo necesita unos 10 nodos para caber en 300 s, y 10 nodos cuestan 1874 $ al mes, frente a un presupuesto de 1100 $. Particionar por día no cuesta nada y hace el trabajo unas 18 veces más rápido.

La idea es esta: un control de calidad lee la porción que controla, así que la tabla tiene que estar organizada por la columna por la que filtra el control. Particiona por la fecha de la carga, y un control nocturno cuesta lo mismo el primer día y el último.

## Lo que el simulador deja fuera

El simulador no ejecuta los controles: no sabe si un control pasa, así que cada tarea envía un resultado y nunca se retiene nada. La poda se modela como una parte de la tabla: `day` lee los días que necesita el filtro (al menos uno), `hour` las horas; los motores reales también se saltan archivos por las estadísticas de sus columnas, lo que ayuda menos a una tabla entera que las particiones. La velocidad de lectura es fija, 0,5 GB por segundo por tarea; las lecturas reales dependen del formato de archivo, de las columnas leídas y de la red. Escanear no cuesta nada por byte aquí (una tabla del lago cobra solo lo que guarda); en un servicio que cobra por byte escaneado, el escaneo completo también aparecería en la factura cada noche. El trabajo de carga y los informes de las 6:00 no se simulan: la carga tardía se modela como un plazo más corto.

## Para probar

- Pon el Particionado de la referencia en `hour`. Los controles piden días enteros, así que leen los mismos 12 GB y el trabajo tarda lo mismo.
- Construye el diseño del reto (un nodo de Spark con la tabla particionada por día) y compara sus 126 s con los 33 s de la referencia.
- Dale 10 nodos al primer intento. Llega a tiempo la noche tardía, a 1874 $ al mes.
