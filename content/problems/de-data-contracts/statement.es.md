# Contratos de datos entre equipos

## El producto

Dos equipos comparten un formato de mensaje. El equipo de Pedidos lleva el servicio de Pedidos: cuando un cliente hace un pedido, publica un evento "pedido realizado" en una Cola y responde a la tienda web. El equipo de Facturación lleva los workers de facturas, que toman cada evento de la Cola y escriben la factura del pedido en la base de datos de Facturación, y la API de Facturación, que muestra las facturas a los clientes.

Los dos equipos acordaron los campos del evento: el contrato de datos. El equipo de Pedidos despliega varias veces al día, normalmente como canario: la versión nueva llega primero a una cuarta parte de las instancias de Pedidos, y se revierte si algo pinta mal. El mes pasado un canario renombró un campo (`total` pasó a ser `amount`). El servicio de Pedidos no vio nada raro. Los workers de facturas no podían leer los eventos nuevos, los reintentaron y los movieron a la cola de mensajes fallidos, y el equipo de Facturación pasó un día buscándolos y reenviándolos a mano.

Tú diseñas el camino entre los dos equipos para que el próximo cambio incompatible no pueda volver a hacer eso.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico en el pico | 600 peticiones/s: 300 pedidos y 300 consultas de facturas por segundo |
| Latencia p95 (consultas de facturas, y pedidos hasta completar) | 1000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos; 1 % o menos mientras un canario envía un evento incompatible (disponibilidad del 99 % o más) |
| Pedidos perdidos | 0 |
| Pedidos en la cola de mensajes fallidos | 0 |
| Presupuesto | 1600 $ al mes |

## El tráfico

- **Hacer un pedido** (50 %). La petición de la tienda web puede pasar por un balanceador de carga y llega al servicio de Pedidos (tarjetas App Server). Este publica el evento en una Cola y responde. Un worker de facturas (una tarjeta Worker) toma el evento y escribe la factura en la base de datos de Facturación (una Base de datos SQL). Esta latencia se mide hasta completar: desde el pedido hasta que su factura está escrita. Hay 5 000 000 de claves de pedido, todas más o menos igual de probables.
- **Abrir una factura** (50 %). La petición puede pasar por un balanceador de carga y llega a la API de Facturación (tarjetas Microservicio), que lee la factura de la base de datos de Facturación. Las facturas recientes se abren más a menudo (una popularidad Zipf de 0,8).

Escribir una factura le lleva a un worker de facturas unos 100 ms de mediana, más la escritura en la base de datos.

Cuando un consumidor no puede leer un mensaje, la Cola se lo vuelve a entregar, hasta sus **Reintentos máximos** (3 por defecto). Después va a una Cola de mensajes fallidos, si hay una conectada desde la Cola con una arista Publish, y si no, se pierde. Un pedido en la cola de mensajes fallidos no se pierde, pero tampoco se factura: alguien tiene que encontrarlo, arreglarlo y reenviarlo. Cada entrega de un mensaje ilegible le cuesta al worker su tiempo de servicio completo.

Una Cola puede **Validar esquemas al publicar (registro de esquemas)**: cada mensaje se comprueba contra el contrato cuando se publica, y el que no encaja se rechaza enseguida. El rechazo es un error para la petición que lo publicó, así que el servicio de Pedidos ve su propio despliegue fallido de inmediato.

La tienda web es una tarjeta Cliente. Su ajuste de **Reintentos** hace que vuelva a intentar una petición fallida tras su Espera entre reintentos (100 ms, que se duplica en cada intento); un intento nuevo es una petición nueva, así que puede llegar a una instancia de Pedidos con la versión antigua.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay una prueba más oculta, y solo ves su nombre: **El canario del equipo de Pedidos renombra un campo en una cuarta parte de sus mensajes durante 30 s**. Dura 90 s. Tu diseño tiene que pasar las dos.
