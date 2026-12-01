# Evolución de esquemas en un stream

## El producto

Diriges la plataforma de datos de una app de reparto de comida. Cada vez que un pedido cambia de estado (aceptado, en cocina, recogido, entregado), el servicio de pedidos publica un evento en un Stream (Kafka). Un actualizador de seguimiento consume el stream y escribe el último estado de cada pedido en una tabla de seguimiento NoSQL, que la app del cliente lee para mostrar "Tu repartidor está a 3 minutos".

Los eventos se codifican con un esquema, y el actualizador de seguimiento los decodifica con la versión con la que se compiló. El servicio de pedidos es de otro equipo. Despliegan varias veces al día, y un día una versión renombra un campo. Su servicio funciona, sus pruebas pasan y no ven ningún error. Tu consumidor no puede leer los eventos nuevos.

Un consumidor no puede saltarse un registro que no sabe leer: perdería un cambio de estado de un pedido sin saber cuál era. Así que lo reintenta, una y otra vez. Un Stream entrega cada partición a un solo hueco consumidor a la vez, en orden, así que todos los eventos que hay detrás de ese registro en su partición esperan.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 400 eventos/s |
| Tiempo p95 hasta que un evento llega a la tabla de seguimiento | 2 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos (8 % durante una versión mala) |
| Eventos perdidos | ninguno |
| Presupuesto | 2.400 $ al mes |

## El tráfico

- **Publicar un cambio de estado de un pedido** (100 %). La petición puede pasar por un balanceador de carga y llega al servicio de pedidos (tus Servidores de aplicaciones), que publica el evento en el Stream. Un Worker lo consume y lo escribe en la tabla de seguimiento NoSQL. El tiempo se mide desde que el servicio de pedidos recibe el cambio hasta que la tabla de seguimiento lo tiene.

El actualizador de seguimiento dedica unos 0,1 s a cada evento. Un Stream da cada partición a un solo hueco consumidor a la vez, así que las Particiones del Stream limitan cuántos eventos se procesan a la vez.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico de arriba, en el pico.

Hay una prueba más oculta, y solo ves su nombre: **Una versión del servicio de pedidos escribe una quinta parte de sus eventos en un formato nuevo, y se revierte a los 20 s**. Tu diseño tiene que superar las dos.

Durante esa versión, el servicio de pedidos puede devolver errores por los eventos que no pudo publicar (hasta el 8 % de las peticiones de la prueba): el otro equipo ve los errores y revierte. Lo que la tabla de seguimiento nunca debe hacer es quedarse minutos por detrás.
