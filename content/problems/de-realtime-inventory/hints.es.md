## 1

Un recuento está obsoleto desde su confirmación hasta que el modelo de lectura recibe el cambio. Si el modelo de lectura se refresca una vez por minuto, cada cambio deja su artículo obsoleto medio minuto de media. ¿Cuántos artículos son eso con 50 cambios por segundo, y con 1000? Los artículos populares, que son los que más consultan los compradores, son los que más cambian.

## 2

Aplica cada cambio por separado, en cuanto se confirma: el log de cambios de la base de datos alimenta un Stream, y un consumidor escribe cada cambio en la Caché en milisegundos. Después dimensiona la tubería para las rebajas: cada cambio ocupa un hueco del consumidor unos 10 ms, y el Stream entrega un cambio por partición a la vez. ¿Cuántos cambios hay en curso con 1000 por segundo?

## 3

Conecta PostgreSQL con una conexión de Publicación a Apache Kafka con 16 particiones. Apache Flink con 4 instancias (16 huecos) y Ventana Ninguno lo consume, lee PostgreSQL y escribe en Redis. Delante: un AWS ALB y 2 Servidores de aplicaciones Go, que leen Redis en modo cache-aside con PostgreSQL detrás.
