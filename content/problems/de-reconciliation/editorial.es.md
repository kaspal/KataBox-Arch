# Editorial

## Adónde va la carga

Todos los números son en tiempo simulado: 1 s equivale a 30 segundos reales. El trabajo son 3.200 segundos-ejecutor en 2.000 tareas. Si fuera uniforme, 32 ejecutores lo harían en unos 100 s más la sobrecarga por tarea. No es uniforme. Los tamaños de las tareas siguen las transacciones de los comercios (un sesgo Zipf de 1,0 sobre 2.000 grupos de comercios), así que la tarea de la plataforma de transporte son 3.200 ÷ 8,18 ≈ 391 segundos-ejecutor, y las siguientes unos 196, 130 y 98 s.

Una tarea corre en un ejecutor. Por grande que sea el clúster, el trabajo no puede terminar antes de esa tarea de 391 s, multiplicada por su ruido, más el tiempo que esperó a un ejecutor. En una noche normal no pasa nada: 720 s son casi el doble de la tarea caliente. Cuando el fichero de liquidación llega cuatro horas tarde, la ventana es de 240 s, y la tarea caliente sola ya es más larga. Ningún tamaño de clúster cambia esto; solo el tamaño de la tarea.

## El diseño de referencia

Una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 8 instancias y 4 ejecutores por nodo (32 ejecutores) y **"Salting (dividir tareas calientes)" en 16**, conectada con Query a una tarjeta de Almacenamiento de objetos Amazon S3 (el fichero de liquidación y el extracto del libro mayor) y con Query a una tarjeta de Almacén de datos Snowflake (los resultados). Cuesta unos 1.784 $ al mes: 1.400 $ de los 8 nodos, 381 $ de Snowflake, que solo factura mientras está despierto para recibir las escrituras, y 3 $ de S3.

El salting en 16 divide cada una de las 20 tareas más grandes (el 1 % superior) en 16 piezas iguales. La tarea de la plataforma de transporte se convierte en 16 piezas de unos 24 s, y ninguna tarea del trabajo dura más. La duración del trabajo pasa a ser su trabajo total dividido entre los ejecutores: termina en unos 150 s, tanto en una noche normal como cuando el fichero llega tarde, en torno al 63 % de la ventana tardía y una quinta parte de la normal.

¿Por qué 8 nodos? Cuando el trabajo es uniforme, los nodos vuelven a acortarlo. Con 6 nodos y el mismo salting termina en unos 194 s, pasa pero con solo 46 s de margen la noche tardía. ¿Por qué 16 piezas? Con salting en 4 la tarea caliente se convierte en 4 piezas de unos 98 s, y con 8 nodos el trabajo termina en unos 229 s, a pocos segundos del plazo de 240 s. Dieciséis piezas de unos 24 s dejan el trabajo bien repartido.

Para el reto de coste, un diseño de prueba se queda en el 63 % del coste de la referencia, por debajo del objetivo del 65 %. Mantiene el salting en 16, usa 5 nodos y escribe los resultados en un Almacén de datos ClickHouse en vez de Snowflake. Lo que pierde es el margen en la noche tardía.

## Por qué falla el primer intento

Un primer intento habitual ve un trabajo que tarda mucho y compra un clúster más grande: 10 nodos (40 ejecutores), sin salting. Cuesta unos 2.333 $ al mes (1.750 $ de los nodos y unos 580 $ de Snowflake, que se queda despierto más tiempo mientras termina la tarea larga) y supera "Una noche normal": el trabajo termina en unos 410 s frente a 720 s. La mayor parte del clúster está ociosa la mayor parte de ese tiempo: todas las tareas pequeñas acaban pronto, y el trabajo espera a un solo ejecutor.

"El fichero de liquidación llega cuatro horas tarde, y el corte del banco no se mueve" lo rompe. El trabajo es el mismo, unos 410 s, y el plazo es de 240 s. Falla en todas las semillas por incumplir el SLO.

Más nodos no tocan la causa. El mismo trabajo sin salting en 8 nodos termina en unos 416 s, así que los dos nodos de más por los que el primer intento pagaba 350 $ al mes ahorraban unos 6 s. La tarea caliente son 391 s sea cual sea el clúster, y hasta su ejecución con más suerte queda muy por encima de 240 s.

## Lo que el simulador deja fuera

El tiempo se reduce 30 veces, como dice el enunciado; lo que importa son las proporciones entre los tamaños de las tareas y el plazo. El sesgo del trabajo es fijo: todas las pruebas usan los mismos datos, así que la prueba oculta acorta la ventana en vez de hacer los datos más calientes. El salting aquí es un ajuste; en un join real significa añadir una sal aleatoria a las filas del comercio caliente en el lado grande, copiar las filas del libro mayor correspondientes una vez por valor de sal y volver a combinar los resultados parciales, lo que cuesta shuffle y memoria extra que el simulador no cobra. El simulador divide exactamente el 1 % de tareas más grandes; un trabajo real tiene que encontrar antes sus claves calientes, con estadísticas de las tablas o con ejecución adaptativa de consultas. El coste mensual supone que el clúster funciona todo el mes; un clúster nocturno real puede apagarse durante el día. No se juzga si las conciliaciones son correctas.

## Cosas que probar

- Pon el salting de la referencia en 1 y ejecuta la prueba oculta: los mismos 8 nodos terminan en unos 416 s.
- Prueba el salting en 4 y compara el tiempo de la noche tardía (unos 229 s) con el de la referencia.
- Dale al primer intento 12 nodos y mira lo poco que se mueve el tiempo de la noche normal.
