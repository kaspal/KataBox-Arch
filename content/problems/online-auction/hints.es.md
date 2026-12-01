## 1

En los últimos segundos de una subasta todo pasa a la vez: más visitas a la página, más pujas por los mismos pocos artículos, y una nueva puja máxima que enviar a cada pujador tras cada una. ¿Cuál de estas cargas crece en una tarjeta que dimensionaste para una tarde normal, y qué decide cuál de dos pujas en el mismo momento gana?

## 2

Leer la puja máxima y después escribir la tuya deja un hueco en el que otra puja lee la misma puja máxima. La base de datos tiene que comparar y escribir en un solo paso, para que una puja se guarde solo si sigue siendo más alta. Y un gateway de WebSocket solo envía cierto número de mensajes por segundo: cuando el cierre multiplica las nuevas pujas máximas, los gateways tienen que seguir el ritmo de la ráfaga, no solo mantener las conexiones.

## 3

Pon un AWS ALB delante de 6 Go App Servers, con una Redis Cache delante de PostgreSQL para las páginas de las subastas. En la tarjeta de PostgreSQL, activa "Escrituras condicionales (comprobar y escribir en un paso)". Dale 9 instancias al gateway de envío Socket.IO: cada una envía 50 000 mensajes por segundo, y en el cierre el sitio envía 300 000.
