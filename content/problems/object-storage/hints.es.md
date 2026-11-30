## 1

Cada petición toca el índice de claves, y cada escritura lo toca dos veces. Cuando un cliente multiplica las escrituras, ¿qué tarjeta tiene que recibir todas?

## 2

Las réplicas de lectura no ayudan: todas las escrituras del índice van a un solo primario. El índice tiene que repartir sus escrituras entre muchas máquinas. Haz hash de la clave completa del objeto (bucket más nombre), para que incluso los objetos de un solo bucket caigan en todas las particiones. Deja margen, porque los objetos con más movimiento siguen acumulándose en la partición que los guarda.

## 3

Mantén el AWS ALB, 20 instancias Go del front-end y dos tarjetas MinIO de nodos de datos, y pon el índice de claves en Cassandra con 6 particiones.
