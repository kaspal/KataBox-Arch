# Seguimiento de pedidos a domicilio

## El producto

Tienes una app de comida a domicilio. Mientras un pedido va de camino, el móvil del repartidor envía su posición cada pocos segundos, y el cliente ve una pequeña moto moverse por el mapa. El cliente mantiene abierta una conexión WebSocket, y cada nueva posición de su repartidor baja por ella. Nadie más sigue a ese repartidor.

Solo importa la última posición. Cuando llega una nueva, la anterior ya no vale nada: la pantalla muestra dónde está el repartidor ahora, no dónde estaba. El historial del trayecto lo guarda otro sistema y no forma parte de este problema.

Las noches son movidas, y el mal tiempo las hace más movidas aún: cuando llueve, todo el mundo pide a la vez.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 10 000 peticiones/s y 40 000 conexiones abiertas |
| Latencia p95 | 250 ms o menos |
| Errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Clientes conectados | 99 % o más en cada segundo |
| Presupuesto | 720 $ al mes |

## El tráfico

- **El móvil de un repartidor envía su posición** (96 %, 9600 por segundo). La petición puede pasar por un balanceador de carga y llega a un App Server, que escribe la posición, ya sea en una caché usada como almacén o en una base de datos. Hay 40 000 pedidos de camino, y cada repartidor envía más o menos el mismo número de actualizaciones, así que ninguna clave está más caliente que otra.
- **Un cliente abre la pantalla de seguimiento** (4 %, 400 por segundo). Un App Server lee la última posición del repartidor del pedido, de una caché o de una base de datos.
- **Clientes siguiendo su pedido**. 40 000 clientes mantienen una conexión WebSocket, a través de un balanceador de carga hasta un gateway de WebSocket, desde el principio. Cada uno recibe la nueva posición de su repartidor cada 4 segundos de media: 10 000 envíos por segundo en total. Para ellos, la latencia es el tiempo que tarda en llegar una posición, y una conexión rechazada cuenta como error.

En este problema no hay servicios externos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una cena entre semana**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Lluvia un viernes por la noche**. Tu diseño tiene que superar las dos.
