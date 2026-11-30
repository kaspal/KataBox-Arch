# Solución comentada

## Adónde va la carga

A 3000 peticiones por segundo, 2700 son visitas a páginas y 300 son pedidos. Las visitas están muy desequilibradas: con una popularidad Zipf de 1,2 sobre 1 millón de registros, el registro más buscado se lleva por sí solo alrededor del 19 %, unas 500 lecturas por segundo en un día normal. Una tabla NoSQL guarda cada registro en una partición, así que todas esas lecturas van a la misma partición, tenga la tabla las particiones que tenga. Una partición de DynamoDB sirve unas 3000 lecturas por segundo, y una escritura le cuesta lo mismo que 3 lecturas.

"Un lanzamiento de zapatillas" multiplica el tráfico por 5 durante 30 segundos. El registro más buscado recibiría entonces unas 2500 lecturas por segundo por sí solo, casi una partición entera, antes de contar los demás registros que la comparten. Los pedidos también se multiplican por 5, hasta 1500 por segundo, y cada uno es una lectura y una escritura que ninguna caché puede absorber.

Además, los pedidos compiten. El 20 % son de un producto muy buscado, que está en 5 almacenes: en un día normal son 60 pedidos por segundo, 12 por cada registro de stock. En "Las últimas unidades de un artículo popular" los pedidos se duplican, y 24 pedidos por segundo llegan a cada uno de esos registros. Una lectura y una escritura tardan unos milisegundos, así que a menudo dos pedidos leen la misma cifra antes de que ninguno escriba.

Así que hay tres problemas distintos: las lecturas de un registro muy buscado, el volumen de escrituras durante un lanzamiento y los pedidos que compiten por la misma cifra.

## El diseño de referencia

Un AWS ALB envía a los compradores a 4 Go App Servers. Las visitas a páginas pasan en modo cache-aside por una Redis Cache con un TTL de 5 s, delante de una tabla DynamoDB con 16 particiones y "Escrituras condicionales (comprobar y escribir en un paso)" activado. Los pedidos leen y escriben directamente en la tabla. Cuesta unos 1106 $ al mes: 776 $ de DynamoDB, 280 $ de los App Servers, 25 $ del ALB y 24 $ de Redis.

Cada pieza resuelve uno de los problemas:
- **La caché se lleva las lecturas calientes.** La página de un producto muy buscado se responde desde Redis, y su registro se lee de la tabla más o menos una vez cada 5 segundos en lugar de miles de veces por segundo. El TTL baja de los 300 s por defecto a 5 s porque una cifra de stock cambia con cada pedido: un "quedan 3" de hace 5 minutos podría estar muy equivocado, mientras que uno de hace 5 segundos es una pista razonable. Aun así, alrededor del 47,5 % de las lecturas de stock son anteriores al último pedido en un día normal. Eso se acepta: la página es una pista, y el pedido es lo que decide.
- **Las particiones se llevan las escrituras.** Los pedidos no se pueden cachear. 16 particiones en lugar de las 4 por defecto reparten los 1500 pedidos por segundo del lanzamiento entre más particiones. En DynamoDB bajo demanda, aquí las particiones no cuestan nada extra; pagas por petición.
- **La escritura condicional evita vender de más.** El pedido escribe "una unidad menos, solo si la cifra sigue siendo la que leí" (una expresión de condición de DynamoDB). Cuando dos pedidos compiten, una escritura tiene éxito y la otra se rechaza limpiamente: a ese cliente se le dice que el artículo se acaba de agotar en ese almacén, y la tienda puede ofrecerle el siguiente.

En "Un día normal" el p95 es de unos 26,6 ms, sin errores, y la tabla está ocupada en torno al 5 %. En "Un lanzamiento de zapatillas" el p95 se queda en unos 26,6 ms, con alrededor de un 0,006 % de errores. En "Las últimas unidades de un artículo popular" el p95 es de unos 29,9 ms, sin ventas de más.

El ajuste mostró que hace falta cada pieza:
- La caché y las escrituras condicionales con las 4 particiones por defecto fallan el lanzamiento: alrededor de un 1,11 % de errores, porque los pedidos del lanzamiento llenan las particiones.
- Las escrituras condicionales y 32 particiones sin caché también fallan el lanzamiento: alrededor de un 6,2 % de errores. Más particiones reparten muchos registros, pero el registro más buscado sigue teniendo una sola partición, y está llena.

Otro almacén cambia los números. Un clúster de Cassandra autogestionado de 4 nodos, con escrituras condicionales y sin caché, pasa todas las pruebas por unos 1305 $ al mes: aquí cada partición de Cassandra es un nodo entero, con mucho más margen que una partición de DynamoDB, así que cabe un registro muy buscado. Es la misma lección a mayor escala: un registro muy buscado sigue viviendo en un solo sitio, y un lanzamiento más grande lo llenaría.

## Por qué falla el primer intento

Un primer intento habitual son los mismos App Servers sobre una tabla DynamoDB con los valores por defecto: 4 particiones, sin escrituras condicionales y sin caché. Los pedidos leen la cifra y luego la escriben. Cuesta unos 1786 $ al mes, sobre todo por las lecturas que una caché habría absorbido, y pasa "Un día normal" con un p95 de unos 27,7 ms. La tabla ya está ocupada en torno al 44 %.

"Un lanzamiento de zapatillas" lo rompe enseguida. Desde el primer segundo del pico, alrededor del 53 % de las peticiones fallan cada segundo, y alrededor del 44,4 % fallan en el conjunto de la ejecución. La partición que guarda el registro más buscado no da abasto, y las demás están llenas con los pedidos del lanzamiento.

"Las últimas unidades de un artículo popular" lo rompe de otra forma. Sus errores son bajos, alrededor del 0,1 %, pero 2311 unidades se venden dos veces en un minuto: parejas de pedidos que leyeron la misma cifra y escribieron "una menos". La prueba no permite ninguna.

La idea es esta: más particiones reparten muchas claves pero nunca dividen una clave caliente, así que las lecturas calientes que pueden tener un poco de retraso van a una caché. Y una cifra que tiene que ser exacta se cambia con una escritura condicional, nunca con una lectura y una escritura aparte.

## Lo que el simulador deja fuera

DynamoDB real divide con el tiempo una partición caliente y añade capacidad de ráfaga, y DAX es la caché gestionada que se suele poner delante; aquí las particiones son fijas y Redis hace de caché. Aquí un pedido toma una unidad de un almacén: no se simula pasar al siguiente almacén cuando uno se agota, retener el stock mientras se cobra, ni devolver stock por devoluciones. Las escrituras condicionales en Cassandra (transacciones ligeras) cuestan varios viajes de ida y vuelta en la vida real; aquí cuestan lo mismo que una escritura normal.

## Cosas que probar

- Desactiva las escrituras condicionales en la referencia y ejecuta "Las últimas unidades de un artículo popular". Cuenta las ventas de más.
- Quita la Redis Cache de la referencia y sube las particiones a 32. Ejecuta "Un lanzamiento de zapatillas" y compara sus errores con los de la referencia.
- Pon el TTL de la caché en 60 s y ejecuta "Un día normal". Compara cuántas lecturas de stock están desfasadas con un TTL de 5 s.
