# Editorial

## Adónde va la carga

El primario tiene 32 huecos, y todo los comparte. Las sentencias en vivo son cortas: unos 5 ms cada una. De noche, 1000 peticiones por segundo mantienen ocupados unos 5 huecos; por la mañana, 3000 por segundo mantienen ocupados unos 15. Un trozo del relleno es lo contrario: una actualización de 25 MB ocupa un hueco durante unos 2 s. Así que cada ejecutor que escribe un trozo le quita un hueco al tráfico en vivo mientras escribe, y una tarea pasa casi todo su tiempo haciendo justo eso.

Eso convierte el número de ejecutores en el límite de velocidad del relleno, y en el único que importa:
- **Demasiados**, y por la mañana los 15 huecos del tráfico en vivo más los del relleno no le dejan sitio al primario. Las sentencias en vivo hacen cola detrás de trozos que tardan 2 s cada uno.
- **Demasiado pocos**, y los 600 trozos no terminan en 6 horas. 600 tareas de unos 2,25 s cada una son 1350 segundos de ejecutor: en 360 s son 3,75 ejecutores sin ningún margen, y las escrituras reales tienen una cola lenta.

La respuesta correcta está en medio: tan lento como sea posible terminando aun así holgadamente dentro del plazo.

## El diseño de referencia

El camino en vivo es un AWS ALB y los Go App Servers con sus 2 instancias por defecto, que leen y escriben en el primario PostgreSQL, con su concurrencia en los 32 que fija el enunciado. El relleno corre en una tarjeta de lotes Apache Spark en Amazon EMR con **2 instancias** de los 4 ejecutores por defecto: 8 trozos a la vez, conectada al primario con una arista Query.

Cuesta unos 775 $ al mes: 350 $ la tarjeta de lotes, 260 $ el primario, 140 $ los App Servers y 25 $ el balanceador de carga.

"El relleno en una noche tranquila" lleva el tráfico en vivo a 1000 peticiones por segundo. El relleno termina en unos 200 a 210 s, holgadamente dentro del plazo de 360 s. La p95 en vivo es de unos 28,8 ms, sin errores, y el primario está ocupado en torno a un 31 % en la prueba.

"La hora punta de la mañana llega a mitad del relleno" triplica el tráfico en vivo a partir del segundo 30 y lo mantiene así. Los 8 huecos del relleno y los 15 o así del tráfico en vivo todavía caben en 32 con sitio para las ráfagas. La p95 en vivo se queda en unos 28,8 ms, sin errores, y el relleno termina en unos 210 a 230 s, un poco frenado por el primario más ocupado. El primario está ocupado en torno a un 69 % en la prueba.

Props cambiadas respecto a sus valores por defecto:
- **Instancias de lotes 2** (por defecto 4). Es el freno. 8 ejecutores ocupan unos 8 de los 32 huecos del primario. Con 1 instancia (4 ejecutores) el relleno no cumple el plazo de 360 s, ya en la noche tranquila. Con 3 instancias (12 ejecutores) todavía pasa, con una p95 por la mañana de unos 30,5 ms, pero más cerca del límite. Con las 4 instancias por defecto rompe la mañana, como muestra la siguiente sección.
- **Concurrencia SQL 32**, el tamaño de instancia que fija el enunciado.

No hay reto de coste en este problema: el diseño más barato que encontró la búsqueda y que supera todas las pruebas cuesta 635 $, el 82 % de la referencia, no por debajo del 80 %.

## Por qué falla el primer intento

El primer intento obvio ejecuta el relleno en una tarjeta de lotes con sus valores por defecto: 4 instancias de 4 ejecutores, 16 trozos a la vez, tan rápido como va el clúster. Cuesta unos 1125 $ al mes. En la noche tranquila pinta muy bien: el relleno termina en unos 100 a 120 s, un tercio de la ventana, y la p95 en vivo es de unos 28,8 ms. La noche tiene sitio para 16 trozos: 5 huecos en vivo más 16 son 21 de 32.

Entonces llega el tráfico de la mañana mientras el relleno sigue escribiendo. El tráfico en vivo necesita unos 15 huecos, y el relleno ocupa unos 16, cada uno durante 2 s seguidos. Al primario no le queda holgura. Las sentencias en vivo esperan detrás de los trozos, los App Servers retienen sus huecos mientras esperan, y sus colas se desbordan. Falla en torno al 1,5 % de todas las peticiones de la prueba, y la p95 en vivo llega a unos 434 ms. Los compradores ven errores al pagar mientras el relleno siga escribiendo.

La idea es esta: un relleno es un trabajo de fondo sobre una base de datos compartida y en vivo, y su velocidad es un ajuste que eliges, no "lo más rápido que vaya". Dale el ritmo que cumple el plazo con margen, y deja el resto del primario al tráfico para el que existe. Terminar antes no compra nada; quitarle huecos al primario en mal momento rompe el producto.

## Lo que el simulador deja fuera

La carga de un relleno real es sobre todo E/S, registro de escritura anticipada (WAL) y tráfico de replicación, más bloqueos de filas que pueden frenar actualizaciones en vivo de los mismos pedidos. Aquí es solo los huecos que ocupa cada trozo. Los frenos reales suelen ser una pausa entre trozos, un tamaño de trozo menor o una comprobación del retraso de las réplicas, ajustados mientras corre el trabajo; aquí el único freno es el número de ejecutores, fijo toda la ejecución. El resto de una migración en línea (añadir la columna, escribir por los caminos viejo y nuevo, validar los datos y después añadir la restricción) queda fuera de este problema. La ventana de 6 horas está escalada a 360 segundos simulados.

## Cosas que probar

- Pon la tarjeta de lotes a 4 instancias y ejecuta la prueba visible, y después la oculta. Compara la hora a la que termina el relleno con la p95 en vivo por la mañana.
- Ponla a 1 instancia y ejecuta la noche tranquila. ¿Cuánto se pasa del plazo el relleno?
- Empieza con 3 instancias y mira la ocupación del primario cuando empieza la hora punta.
