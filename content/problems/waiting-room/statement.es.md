# Sala de espera virtual para una venta de 1 millón de personas

## El producto
Una empresa de videojuegos vende un pack de consola limitado en su propia tienda online. Un millón de personas se han apuntado para que les avisen cuando se abra la venta, y ese día todas tienen la página abierta, esperando. En cuanto se abre, pulsan Comprar en los mismos pocos segundos.

Comprar es un pago en la base de datos SQL de la tienda: una transacción que reserva el stock, escribe el pedido y sus líneas, y registra el pago. Lee y escribe unos 192 KB de filas y páginas de índice, así que la base de datos tarda unas 4 veces lo que tarda en una escritura pequeña: unos 20 ms de mediana. La base de datos ejecuta 100 transacciones a la vez (su concurrencia).

Un comprador puede esperar su turno, siempre que le llegue. Una página que dice «estás en la fila» está bien; una página de error no, y no se puede perder a nadie que haya pulsado Comprar.

## Lo que debes cumplir
| Objetivo | Valor |
| --- | --- |
| Tráfico pico antes de la venta | 400 peticiones/s |
| p95 del tiempo hasta un pago terminado, antes de la venta | 1 s o menos |
| p95 del tiempo hasta un pago terminado, cuando se abre la venta | 60 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Compradores perdidos | 0 |
| Presupuesto | 1000 $ al mes |

## El tráfico
- **Entrar en la venta y pagar** (100 %). La petición puede pasar por componentes de borde, como un balanceador de carga, y luego llega a la puerta de entrada de la tienda en un App Server. Desde ahí, una de dos:
  - el App Server hace él mismo el pago en la primaria de la base de datos SQL, y el comprador lo espera; o
  - el App Server pone al comprador en una Queue, la sala de espera, y responde enseguida con su puesto en la fila. Los Admission Workers sacan a los compradores de la Queue en orden y hacen su pago en la primaria de la base de datos SQL.

El tiempo de un comprador se mide desde que pulsa Comprar hasta que su pago queda confirmado, sea cual sea el camino. Dejar pasar a un comprador le cuesta a un worker unos 5 ms de trabajo propio, más la llamada del pago: pon el tiempo de servicio de tus Admission Workers en 5 ms.

## Las pruebas
Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:
- **El día antes de la venta**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Se abre la venta**. Tu diseño tiene que superar las dos.
