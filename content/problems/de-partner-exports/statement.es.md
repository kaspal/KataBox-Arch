# Exportaciones diarias para socios

## El producto

Un marketplace de alimentación vende los productos de 600 marcas. Cada mañana cada marca, un socio, recibe un fichero con las ventas de ayer de sus productos: unidades, precios y tiendas. Los ficheros van a un bucket compartido de Almacenamiento de objetos (Amazon S3), una carpeta por socio, y los sistemas de los socios los recogen a las 06:00. Las ventas del día están listas para exportar a las 05:30, así que la exportación tiene una ventana de 30 minutos.

Hoy la exportación es un script en una sola máquina. Genera los ficheros uno detrás de otro: lee las ventas del socio, escribe el fichero y pasa al siguiente socio. Normalmente termina en menos de 25 minutos. El equipo de datos quiere un diseño que termine también en una mala noche.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Trabajo | 1200 segundos-ejecutor en 600 tareas, una por socio, que empiezan en 0 s |
| Plazo | la exportación entera termina en 1800 s (30 minutos) desde que empieza |
| Errores | 0,1 % o menos |
| Presupuesto | 280 $ al mes |

El coste mensual es lo que costarían las tarjetas si funcionaran todo el mes, la misma regla que en todos los demás problemas. Un nodo de Cómputo por lotes cuesta 175 $ al mes. Los precios son los precios didácticos del registro.

## El tráfico

- **Escribir el fichero de ventas de esta noche para cada socio** (un trabajo). Un planificador lo lanza en 0 s, y se divide en 600 tareas, una por socio. Generar un fichero lleva unos 2 segundos-ejecutor de media: el fichero del socio más grande tarda unos 25 s, la mayoría tarda de 1 a 2 s. Cada ejecución de una tarea varía un poco (hasta unas 1,5 veces en el peor caso), y cada tarea paga la sobrecarga por tarea de la tarjeta de lotes (0,2 s por defecto). Luego la tarea escribe su fichero en el Almacenamiento de objetos, lo que tarda unos 50 ms. El trabajo termina cuando se escribe su último fichero.

Modela el trabajo con una tarjeta de Cómputo por lotes conectada con Query a una tarjeta de Almacenamiento de objetos; una tarjeta de Planificador conectada a la de lotes representa la programación. Un nodo de Cómputo por lotes es una máquina de la clase m5.xlarge con 4 vCPU, así que deja "Ejecutores por nodo" en 4 o menos. Tareas en paralelo = nodos × ejecutores por nodo. El script de hoy, que escribe un fichero cada vez, es una tarjeta de lotes con 1 nodo y 1 ejecutor.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una noche normal**: la exportación corre sin que nada falle.

Hay una prueba más oculta, de la que solo ves el nombre: **El almacenamiento de los socios va lento esta noche: cada subida tarda 2 s más**. Tu diseño tiene que pasar las dos.
