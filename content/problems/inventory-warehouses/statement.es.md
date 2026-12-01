# Inventario en varios almacenes

## El producto

Llevas el servicio de stock de una tienda online que envía desde 5 almacenes. La tienda vende 200 000 productos, y el stock de cada producto se cuenta por separado en cada almacén: 1 millón de registros de stock. Cada página de producto muestra el stock ("solo quedan 3, llega mañana"), y ahí sirve una cifra de hace unos segundos. Hacer un pedido reserva una unidad en un almacén, y eso tiene que ser exacto: una unidad solo se puede vender una vez. Si dos pedidos ven la última unidad y los dos se la llevan, un cliente recibe un día después un correo de "lo sentimos, hemos vendido de más". Eso no puede pasar nunca.

Unos pocos productos se llevan casi toda la atención. Cuando sale un producto muy esperado, su página se abre una y otra vez, y sus últimas unidades se van en segundos.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 3000 peticiones/s |
| Latencia p95 | 100 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 1800 $ al mes |

## El tráfico

Las peticiones de los compradores llegan a tus App Servers, a través de un edge si quieres uno. Los registros de stock viven en una tabla NoSQL. Una tabla NoSQL reparte sus registros en particiones, y cada registro vive siempre en la misma partición.

- **Mostrar el stock en la página de un producto** (90 %). Un App Server lee el registro de stock de la tabla NoSQL, a través de una caché si añades una (cache-aside). Las visitas a las páginas están muy desequilibradas: unos pocos productos muy buscados se llevan una gran parte (una popularidad Zipf de 1,2 sobre el millón de registros).
- **Reservar stock para un pedido** (10 %). Un App Server lee el registro de stock y luego lo vuelve a escribir con una unidad menos. Los pedidos están más repartidos que las visitas, porque un pedido toma el stock del almacén más cercano al cliente (una popularidad Zipf de 0,8). Pero el 20 % de los pedidos son de un producto muy buscado, y compiten por su stock en los 5 almacenes. Si dos pedidos leen la misma cifra antes de que ninguno escriba, los dos tienen éxito y la unidad se vende dos veces. El simulador lo cuenta como un conflicto.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Un lanzamiento de zapatillas** y **Las últimas unidades de un artículo popular**. Tu diseño tiene que superar las tres.
