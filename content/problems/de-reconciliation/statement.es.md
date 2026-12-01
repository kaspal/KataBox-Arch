# Conciliación financiera

## El producto

Diriges la plataforma de datos financieros de una empresa de pagos. Cada noche el procesador de tarjetas envía un fichero de liquidación: cada transacción que liquidó ese día para tus comercios, con su importe y sus comisiones. Antes de que la empresa pague a los comercios, un trabajo de Cómputo por lotes (Apache Spark en Amazon EMR) cruza cada transacción del fichero con tu propio libro mayor, comercio a comercio, y escribe el resultado en un Almacén de datos (Snowflake): conciliada, ausente en un lado o con importes distintos. Finanzas revisa las diferencias, y el fichero de pagos va al banco antes de su corte de las 6 de la mañana. Si no llega al corte, miles de comercios cobran un día tarde.

El fichero de liquidación suele llegar a medianoche, lo que deja seis horas. De vez en cuando el procesador tiene una mala noche y el fichero llega horas tarde. El corte no se mueve.

El trabajo se reparte por comercio, una tarea por grupo de comercios. Tus comercios son muy desiguales: la mayoría son tiendas pequeñas, y uno es una gran plataforma de transporte que por sí sola tiene en torno al 12 % de todas las transacciones.

**Tiempo escalado.** La ventana real es de 6 horas. El simulador ejecuta minutos, así que el tiempo se reduce 30 veces: 1 segundo simulado equivale a 30 segundos reales, y la ventana son 720 segundos simulados. El trabajo completo son 3.200 segundos-ejecutor en el simulador (unas 27 horas-ejecutor reales). Todos los números de abajo son en tiempo simulado.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Trabajo | 3.200 segundos-ejecutor en 2.000 tareas sesgadas, empezando en 0 s |
| Plazo | el trabajo completo termina en 720 s desde su inicio (240 s cuando el fichero llega cuatro horas tarde) |
| Errores | 0,1 % o menos |
| Presupuesto | 2.600 $ al mes |

El coste mensual es lo que costarían las tarjetas si funcionaran todo el mes, la misma regla que en los demás problemas (un nodo de Cómputo por lotes cuesta 175 $ al mes bajo demanda; Snowflake solo factura mientras está despierto). Los precios son los precios didácticos del registro.

## El tráfico

- **Conciliar las liquidaciones de anoche con el libro mayor** (un trabajo). Empieza en 0 s y se divide en 2.000 tareas, una por grupo de comercios. Los tamaños de las tareas siguen las transacciones de los comercios: la tarea de la plataforma de transporte son unos 391 segundos-ejecutor de trabajo, la siguiente más o menos la mitad, y la mayoría de las tareas tardan bastante menos de un segundo. Cada tarea espera a un ejecutor libre, lo retiene durante su trabajo (cada ejecución varía un poco, hasta unas 1,5 veces en el peor caso, más la sobrecarga por tarea), luego lee el fichero de liquidación y el extracto del libro mayor del Almacenamiento de objetos y escribe su resultado en el Almacén de datos. El trabajo termina cuando termina su última tarea.

Un nodo de Cómputo por lotes es una máquina de clase m5.xlarge con 4 vCPU, así que deja "Ejecutores por nodo" en 4: lo que dimensionas es el número de nodos. Más ejecutores por nodo se facturan como una máquina mayor, en proporción. Tareas en paralelo = nodos × ejecutores por nodo. Una tarea corre en un ejecutor: más ejecutores nunca hacen más corta una sola tarea.

La tarjeta de Cómputo por lotes tiene un ajuste para esto:

- **Salting (dividir tareas calientes)**: el join añade una "sal" aleatoria a las claves más calientes, de modo que cada una del 1 % de tareas más grandes se divide en este número de piezas iguales que corren en ejecutores distintos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una noche normal**: el fichero llega a tiempo, y el trabajo tiene 720 s.

Hay una prueba más oculta, y solo ves su nombre: **El fichero de liquidación llega cuatro horas tarde, y el corte del banco no se mueve**. Tu diseño tiene que superar las dos.
