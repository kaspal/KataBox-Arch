# Solución comentada

## Adónde va la carga

20 cambios por segundo es poco trabajo para la API, PostgreSQL y Kafka. La captura de cambios no añade nada a la edición en sí: la respuesta sale en la confirmación, y la base de datos publica el cambio desde su log después. El trabajo es la fusión: cada cambio cierra una versión y abre otra en Redshift, unos 300 ms. A 20 cambios por segundo son 20 × 0,3 = 6 fusiones en curso; durante la importación del CRM, a 100 por segundo, son 30. Un hueco del procesador espera a su fusión, una partición del Stream entrega un cambio a la vez y un nodo de Redshift acepta 8 fusiones a la vez, así que los tres tienen que permitir más de 30.

La frescura depende de cuándo se fusiona un cambio. Fusionado en cuanto llega, un cambio llega a la dimensión en menos de un segundo. Juntado en lotes, espera a su lote: una recarga nocturna espera hasta un día, y una ventana tumbling de 60 s espera hasta 60 s más el retraso de la marca de agua. Agrupar tampoco ahorra trabajo aquí: se hacen las mismas fusiones, solo que todas a la vez.

Luego está el reinicio. Un procesador de streams guarda su progreso en cada checkpoint y, después de una caída, vuelve a fusionar cada cambio posterior al último. En una tabla con historial eso no es inofensivo: cada cambio repetido cierra la versión que él mismo abrió y abre una copia, así que el cliente tiene dos versiones actuales y sus pedidos cuentan dos veces. La fusión tiene que ser idempotente, con la posición del cambio en el log de la base de datos (su LSN) como clave, para que una segunda fusión del mismo cambio no haga nada.

## El diseño de referencia

Un AWS ALB envía las ediciones a 2 servidores de aplicación Go, que escriben en PostgreSQL. PostgreSQL tiene un arco Publish (CDC) a un Stream Apache Kafka con 40 particiones. Un Procesador de streams Apache Flink con Ventana `none`, 2 instancias y Concurrencia por instancia 20 (40 huecos) lo consume, con un Intervalo de checkpoint de 10 s, y fusiona cada cambio en un Almacén de datos Amazon Redshift con 5 instancias (40 fusiones a la vez) y "Escrituras idempotentes (dedup)" activadas. Cuesta unos 3258 $ al mes: 25 $ del ALB, 140 $ de los servidores de aplicación, 260 $ de PostgreSQL, 153 $ de Kafka, 700 $ de Flink (20 huecos por instancia se cobran como una máquina cinco veces más grande) y 1980 $ de Redshift.

En un día normal el p95 de la confirmación a la dimensión es de unos 0,64 s, y el procesador y el almacén están ocupados cada uno en torno al 16 %.

"Ventas importa una lista del CRM" envía 5 veces los cambios (100 por segundo) de los 20 s a los 50 s, en una ejecución de 90 s. 40 huecos mueven unas 130 fusiones por segundo, así que la importación cabe: el procesador y el almacén están ocupados en torno al 39 % y el p95 se queda en unos 0,67 s.

"El trabajo de fusión se cae y se reinicia" tira el Procesador de streams a los 50 s durante 10 s, en una ejecución de 120 s. Los cambios esperan en Kafka, así que no se pierde ninguno. Al reiniciarse, el procesador vuelve a fusionar todo lo posterior a su último checkpoint, y el almacén descarta las repeticiones: ningún cambio se fusiona dos veces. El p95 sube a unos 5,7 s mientras se vacía la cola. Sin dedup, el mismo diseño fusiona dos veces unos 209 cambios; el checkpoint de 10 s mantiene corta la repetición, pero solo el dedup la deja en cero.

El Intervalo de checkpoint de 10 s no cambia los duplicados aquí (el dedup los deja en cero con cualquier intervalo); limita cuánto trabajo rehace un reinicio, y por tanto cuánto tarda en vaciarse la cola.

Para el reto de coste, la búsqueda encontró un diseño a un 47 % del coste de la referencia (1538 $): un servidor de aplicación, Amazon Aurora PostgreSQL, una instancia de Flink de 20 huecos y 3 nodos de ClickHouse, todavía con dedup. El objetivo es el 50 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual viene de la recarga nocturna y conserva su costumbre a menor escala: las mismas tarjetas y la misma capacidad, pero el procesador junta los cambios en una ventana tumbling de 60 s y fusiona el lote de cada minuto de golpe. El checkpoint se queda en su valor por defecto de 60 s, y el dedup apagado ("la recarga reemplazaba la tabla entera, así que las repeticiones nunca importaron"). Cuesta los mismos 3258 $.

Está desactualizado desde el principio. En un día normal un cambio espera a que termine su minuto, luego a la marca de agua, luego a su turno en un lote de unas 1200 fusiones que llegan juntas al almacén: el p95 es de unos 63,8 s frente a un límite de 30 s (veredicto "SLO incumplido"). Los lotes además desbordan la cola del almacén en cada vaciado (unas 484 fusiones rechazadas y reintentadas por el stream). Durante la importación del CRM el p95 es de unos 62,5 s.

El reinicio añade el segundo fallo. La caída llega a los 50 s, antes del primer checkpoint a los 60 s, así que el procesador vuelve a fusionar todo desde el principio: unos 1000 cambios fusionados dos veces (veredicto "Solicitudes perdidas"; el límite es 0), cada uno un cliente con dos versiones actuales.

Una ventana más corta ayuda a la frescura pero no arregla el diseño. Con una ventana de 20 s el p95 es de unos 24,2 s en un día normal y 25,1 s durante la importación, por debajo del límite pero gastando casi todo, y el reinicio sigue fusionando cambios dos veces sin dedup.

La idea es esta: una dimensión lentamente cambiante necesita cada cambio, una vez, pronto. La captura de cambios da cada cambio en orden; fusionar cada uno en cuanto llega mantiene fresca la dimensión; y una fusión con la posición del cambio en el log como clave hace inofensivas las repeticiones de un reinicio.

## Lo que el simulador deja fuera

El simulador no guarda versiones: una fusión es una escritura en el almacén de unos 300 ms, mientras que una fusión real de tipo 2 actualiza la versión vieja e inserta la nueva, a menudo en una sola sentencia MERGE. Los almacenes reales prefieren lotes pequeños a fusiones de una fila, y los equipos suelen fusionar cada pocos segundos; el simulador cobra lo mismo cada fusión, así que agrupar aquí solo cuesta frescura. El orden de los cambios de un cliente lo mantiene el stream, y el simulador lo comprueba; un diseño que perdiera el orden (más de un stream, o sin clave) no se modela. El dedup es gratis aquí; una fusión idempotente real necesita guardar la posición del log con cada versión y comprobarla en cada escritura. La recarga nocturna en sí no se simula: es el sistema antiguo que describe el enunciado.

## Para probar

- Cambia la Ventana de la referencia a `tumbling` con una Duración de la ventana de 20 s. El p95 sube a unos 24 s, cerca del límite, y cada lote llega de golpe al almacén.
- Apaga el dedup en la referencia y ejecuta el reinicio: unos 209 cambios se fusionan dos veces con un checkpoint de 10 s.
- Dale a la referencia 3 instancias de Redshift y 24 huecos, y ejecuta la importación del CRM: compara lo ocupado que está el almacén con el 39 % de la referencia.
