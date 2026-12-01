# Controles de calidad de datos y alertas

## El producto

Llevas la plataforma de datos de una tienda en línea. Cada noche, un trabajo de carga añade los pedidos de ayer a una tabla del lago (Apache Iceberg) que guarda un año de pedidos, unos 12 GB al día. A las 6:00 se construyen a partir de esa tabla los informes de finanzas y de ventas, y una carga mala (filas que faltan, precios nulos, una columna de moneda llena de ceros) pondría números equivocados delante de toda la empresa.

Por eso, entre la carga y los informes, un trabajo de Cómputo por lotes (Apache Spark en Amazon EMR) controla los datos de ayer: el número de filas frente al día anterior, nulos, ids de pedido duplicados, valores fuera de rango. Un Planificador (Airflow) lo lanza en cuanto la carga ha terminado. Cada control envía su resultado al servicio de alertas, que avisa al ingeniero de guardia y retiene los informes cuando un control falla. La carga suele terminar a las 5:45, así que los controles tienen 15 minutos. Algunas noches termina tarde, y los controles tienen que acabar igualmente antes de las 6:00.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Trabajo | 200 tareas de 2 segundos de ejecutor cada una, empezando en 0 s |
| Plazo | el trabajo entero termina dentro de los 900 s desde su inicio (300 s cuando la carga llega tarde) |
| Errores | 0,1 % o menos |
| Presupuesto | 1100 $ al mes |

El coste mensual es lo que costarían las tarjetas si funcionaran todo el mes, la misma regla que en todos los demás problemas (un nodo de Cómputo por lotes cuesta 175 $ al mes; una Tabla lakehouse cobra los datos que guarda). Los precios son los precios didácticos del registro.

## El tráfico

No hay tráfico de usuarios que servir: el trabajo nocturno de controles es toda la carga.

- **Controlar los pedidos de ayer** (un trabajo). Empieza en 0 s y se divide en 200 tareas, una por cada porción de los datos de ayer. Cada tarea espera a un ejecutor libre y lo ocupa durante 2 segundos de ejecutor de controles (cada ejecución varía un poco), más la sobrecarga de la tarjeta Batch al arrancar la tarea (200 ms por defecto). Lee su parte de la tabla en la Tabla lakehouse y luego envía sus resultados al servicio de alertas (unos 80 ms en la mediana, 400 ms en el p99). El trabajo termina cuando termina su última tarea.

Cómo se comportan las tarjetas aquí:

- La tabla guarda 365 días de pedidos: 4380 GB. Los controles solo necesitan ayer, pero una tarea lee lo que la tabla le obliga a leer. Con **Particionado** `none` (el valor por defecto) cada consulta lee la tabla entera; con `day` lee solo los días que pide su filtro; con `hour`, solo las horas. La lectura del trabajo se reparte a partes iguales entre sus 200 tareas.
- Una tarea lee la tabla a unos 0,5 GB por segundo, y abrir cada archivo (128 MB, el **Tamaño de archivo objetivo** de la tabla) cuesta un poco más.
- Un nodo de Cómputo por lotes tiene 4 ejecutores (deja "Ejecutores por nodo" en 4; más se cobran como una máquina más grande). Tareas en paralelo = nodos × ejecutores por nodo.
- Pon los **Datos guardados (TB)** de la tabla en lo que guarda: 4,4 TB.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una noche normal: los controles tienen 15 minutos**: el trabajo tiene que terminar dentro de los 900 s.

Hay una prueba más oculta, y solo ves su nombre: **La carga llega tarde: los controles tienen 5 minutos**. Tu diseño tiene que pasar las dos.
