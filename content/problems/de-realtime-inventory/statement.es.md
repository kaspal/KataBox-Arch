# Inventario casi en tiempo real

## El producto

Una cadena tiene 100 tiendas, y cada una vende unos 2000 artículos: 200 000 recuentos de stock. La base de datos de stock, PostgreSQL, es la fuente de verdad: cada venta en caja, entrega y devolución confirma un cambio ahí. La web y la app de tienda muestran «quedan 4 en tu tienda» y «recógelo hoy» desde un modelo de lectura, una copia en Redis de cada recuento, para que miles de compradores por segundo nunca toquen la base de datos.

La cuestión es lo fresca que está esa copia. Un comprador que va en coche a una tienda a por la última unidad, porque la app decía que estaba, ha sufrido una lectura obsoleta. El negocio quiere cada cambio en el modelo de lectura en menos de un segundo desde su confirmación, y muy pocas lecturas que muestren un recuento desfasado, también durante las rebajas del fin de semana.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 5050 peticiones/s |
| Latencia p95 (los cambios de stock se miden hasta que el modelo de lectura los tiene) | 500 ms o menos |
| Lecturas obsoletas | 5 % o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Cambios perdidos | 0 |
| Presupuesto | 1200 $ al mes |

## El tráfico

- **Consultar el stock de un artículo en una tienda** (unas 5000 por segundo). La app puede pasar por un balanceador de carga y llega a tu Servidor de aplicaciones, que lee el recuento de la Caché (cache-aside). Si falla, lee PostgreSQL y rellena la Caché.
- **Una venta o una entrega cambia el stock de un artículo** (unas 50 por segundo). El Servidor de aplicaciones confirma el cambio en PostgreSQL. Después se encarga la captura de cambios: PostgreSQL publica cada cambio confirmado en un Stream (una conexión de Publicación desde la base de datos, que representa a Debezium leyendo el log de escritura anticipada). Un consumidor, un Worker o un Procesador de streams, lo recoge, lee de PostgreSQL las reservas abiertas del artículo para calcular cuántas unidades se pueden seguir prometiendo, y escribe el resultado en la Caché. Un cambio se mide hasta que termina: desde la caja hasta que el modelo de lectura lo tiene. La respuesta a la caja sale en la confirmación.

Los artículos populares se consultan y se venden más a menudo que el resto. Una lectura es **obsoleta** cuando la copia de la Caché de ese recuento es más antigua que el último cambio confirmado del recuento.

Un Stream entrega un cambio por partición a la vez, y un consumidor ocupa un hueco (Instancias × Concurrencia por instancia) mientras lee las reservas y escribe la Caché, unos 10 ms en total. Si el Stream está caído o lleno, los cambios confirmados esperan en el log de PostgreSQL (su búfer de CDC, 300 s) en vez de perderse.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Rebajas de fin de semana: veinte veces los cambios de stock**. Durante las rebajas, los compradores también consultan el stock más a menudo. Tu diseño tiene que superar las dos.
