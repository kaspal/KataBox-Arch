# Editorial

## Adónde va la carga

Llegan 19 600 lecturas de producto y 400 actualizaciones por segundo. Leer un producto le cuesta a la base de datos unos 20 ms, así que una tarjeta PostgreSQL con 100 huecos responde unas 5000 por segundo. Solo las lecturas necesitarían cuatro tarjetas de base de datos. La caché es lo que hace asequible el diseño: con 16 GB caben todos los productos, y con un TTL de una hora casi todas las lecturas aciertan. En un día normal el primario está ocupado en torno a un 11 %, sobre todo con actualizaciones, y la réplica en torno a un 1 %.

Así que la base de datos se dimensiona para los fallos de caché, y son pocos hasta que el clúster de caché cambia de forma. Cuando un nodo entra o sale, cada clave que el cliente coloca ahora en otro nodo falla una vez:
- con **hash módulo nodos**, el nodo de una clave es `hash mod n`. Pasar de 8 a 9 nodos cambia esa respuesta para unas 8 claves de cada 9 (1 − 1/9). Perder uno de 8 la cambia para unas 7 de cada 8;
- con **hashing consistente**, cada nodo es dueño de tramos de un anillo. Un nodo nuevo toma más o menos 1/9 de las claves de los demás; un nodo perdido pasa su 1/8 a sus vecinos. Las demás claves se quedan donde estaban.

El primer caso es casi vaciar toda la caché en el pico. El segundo es una subida pequeña y corta que la base de datos aguanta.

## El diseño de referencia

Los compradores llegan a 6 Go App Servers a través de un AWS ALB. Los App Servers leen una caché Redis de 8 nodos y 16 GB con un TTL de 3600 s y el **reparto de claves en hashing consistente**. Los fallos de caché van a un primario PostgreSQL con una réplica (una arista Replicate), y las actualizaciones van al primario. Las dos tarjetas SQL mantienen el tiempo de servicio de 20 ms que fija el enunciado.

Cuesta unos 1160 $ al mes: 420 $ los App Servers, 260 $ el primario y otros 260 $ la réplica, 195 $ la caché y 25 $ el balanceador de carga. Un día normal tiene una p95 de unos 19,8 ms, con los App Servers ocupados en torno a un 41 % y la caché en torno a un 22 %. El pico de la tarde (1,3 veces el tráfico) mantiene la p95 en unos 19,8 ms, con los App Servers en torno a un 47 %.

"Un noveno nodo de caché se une en el pico" pasa el clúster a 9 nodos en el segundo 20, para siempre. Se mueve más o menos una clave de cada nueve. Los fallos de esas claves llegan a la base de datos de golpe y luego se apagan a medida que cada clave se vuelve a llenar. En la prueba, el primario está ocupado en torno a un 24 % y la réplica en torno a un 14 %. La p95 es de unos 28,2 ms, sin errores.

"Cae un nodo de caché y se sustituye 20 s después" mueve claves dos veces: a 7 nodos en el segundo 20, y de vuelta a 8 en el segundo 40, cuando el sustituto arranca vacío. En la prueba, el primario está ocupado en torno a un 33 % y la réplica en torno a un 23 %. La p95 es de unos 33,7 ms, sin errores.

Props cambiadas respecto a sus valores por defecto:
- **Reparto de claves de la caché: hashing consistente** (por defecto hash módulo nodos). Es la lección: decide si un cambio de nodos mueve una novena parte de las claves o casi todas.
- **Memoria de la caché 16 GB** (por defecto 2 GB). 4 millones de productos de 2 KB necesitan 8 GB. Con 2 GB, tres cuartas partes del catálogo no caben nunca, cada lectura de esa parte va a la base de datos, y hasta un día normal falla con una p95 de unos 50,1 ms.
- **TTL de la caché 3600 s** (por defecto 300 s). Un producto cambia poco. Con 5 minutos, las claves de la cola larga caducan antes de su siguiente lectura: en un día normal el primario está ocupado en torno a un 65 % en vez de un 11 % y la p95 es de unos 47,2 ms, y la entrada del nodo la sube a unos 50,1 ms, un incumplimiento.
- **Instancias de App Server 6** (por defecto 2). Con 2 instancias, los huecos se llenan en un día normal y se descarta en torno al 18,5 % de las peticiones. Con 6 están ocupadas en torno a un 41 %, así que los huecos retenidos mientras una oleada de fallos espera a la base de datos no se agotan.
- **Una réplica**. El nodo que cae y vuelve mueve claves dos veces en 20 segundos. Sin la réplica, esa prueba falla con una p95 de unos 58,7 ms.

El `stampede_guard` de la caché (agrupar los fallos de una misma clave) se deja apagado. Aquí no cambia nada medible: las claves movidas se reparten entre millones de productos, así que casi nunca coinciden dos fallos de la misma clave.

Para el reto de coste, un diseño de prueba cuesta 783 $, el 67 % de la referencia. Mantiene la misma forma con tarjetas Aurora PostgreSQL (190 $ cada una en vez de 260 $), 4 App Servers y 8 GB de caché, que todavía guardan todo el catálogo. Sus App Servers están ocupados en torno a un 79 % en la prueba de la caída del nodo, con poco margen.

## Por qué falla el primer intento

El primer intento obvio es el mismo diseño con el reparto de claves de la caché en su valor por defecto, hash módulo nodos. Cuesta los mismos 1160 $ y supera las dos pruebas visibles igual que la referencia: el reparto no cambia nada hasta que cambia el número de nodos.

Cuando entra el noveno nodo, en torno al 89 % de las claves se mueve de golpe. Todas sus lecturas fallan y van juntas a la base de datos: en la prueba el primario está ocupado en torno a un 70 % y la réplica en torno a un 63 %, frente a un 24 % y un 14 % con un anillo. Los App Servers retienen sus huecos mientras esperan, se quedan sin ellos y descartan peticiones. Falla en torno al 28,4 % de todas las peticiones de la prueba, y la p95 llega a unos 363 ms. Perder un nodo es peor, porque las claves se mueven dos veces: falla en torno al 32,5 % de las peticiones, y la p95 es de unos 393 ms.

La salida con el reparto por módulo es una base de datos dimensionada para un vaciado completo en el pico, pagada todos los meses para cubrir algo que pasa cada pocas semanas. La idea es esta: con el reparto por módulo, cada cambio de nodos vacía casi toda la caché. Un anillo de hash limita el daño a la parte de un nodo, así que la base de datos solo necesita sitio para esa parte.

## Lo que el simulador deja fuera

Un anillo de hash real coloca cada nodo en muchos puntos virtuales para que los tramos queden parejos; aquí la parte movida es exactamente la fórmula de arriba. Los clientes de clúster reales (los hash slots de Redis Cluster, los clientes de Memcached con ketama) también pueden migrar claves en segundo plano o redirigir a los clientes, y el simulador no lo modela. La capacidad no cambia con el número de nodos en este modelo, como si un nodo perdido se sustituyera vacío al instante. Las actualizaciones no invalidan el producto en caché, así que la ejecución informa de lecturas obsoletas; este problema no las limita.

## Cosas que probar

- Cambia el reparto de claves de la referencia a hash módulo nodos y ejecuta las pruebas ocultas. Mira la ocupación de la base de datos y los descartes de los App Servers en los segundos posteriores al cambio.
- Quita la réplica y ejecuta las dos pruebas ocultas. ¿Cuál falla, y por qué esa?
- Vuelve a poner el TTL de la caché en 300 s y compara la carga de la base de datos en un día normal.
