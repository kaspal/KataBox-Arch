# Clúster de caché con hashing consistente

## El producto

Llevas el catálogo de productos de una gran tienda online. Cada página de producto le pide el producto a tu servicio de catálogo: su nombre, precio, fotos y stock. Hay 4 millones de productos. Unos pocos miles se llevan la mayoría de las visitas, pero los compradores también navegan hasta el fondo de la cola larga.

El catálogo vive en PostgreSQL. Montar la respuesta de un producto une varias tablas, así que una lectura tarda unos 20 ms en la base de datos, demasiado lento para hacerlo en cada página vista. Un clúster de caché Redis delante responde casi todas las lecturas. El clúster tiene hoy 8 nodos, y la clave de cada producto vive en uno de ellos.

Un clúster de caché no mantiene los mismos nodos para siempre. El equipo de operaciones añade un nodo cuando falta memoria, y a veces un nodo cae y se sustituye. Cada vez, el cliente tiene que volver a calcular qué nodo guarda cada clave.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 20 000 peticiones/s |
| Lecturas de producto | 98 % de las peticiones |
| Latencia p95 | 50 ms o menos |
| Errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1800 $ al mes |

## El tráfico

- **Mostrar un producto** (98 %). Un App Server puede leer primero una caché. En un fallo de caché lee el producto de un almacén de datos y llena la caché. Los 4 millones de productos tienen una popularidad Zipf de 0,8, y cada producto en caché ocupa unos 2 KB.
- **Actualizar un producto** (2 %, unas 400 por segundo). Un App Server escribe el nuevo precio o stock en el primario de la base de datos.

Dos ajustes los fija lo que usa tu equipo. Mantenlos en todas las tarjetas:

- **Los nodos de la tarjeta de caché: 8.** Una tarjeta de caché representa todo el clúster; su memoria es el total del clúster. El **reparto de claves** del Inspector decide qué nodo guarda una clave: **hash módulo nodos** (por defecto) o **hashing consistente (anillo)**.
- **El tiempo de servicio de las tarjetas SQL: 20 ms**, la consulta del producto.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.
- **El pico de la tarde**: a partir del segundo 20, durante 30 s, el tráfico es 1,3 veces mayor.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Un noveno nodo de caché se une en el pico** y **Cae un nodo de caché y se sustituye 20 s después**. Tu diseño tiene que superar las cuatro.
