## 1

Cuenta los 32 huecos del primario. ¿Cuántos necesita el tráfico en vivo de noche, y cuántos por la mañana? ¿Cuántos ocupa el relleno si todos los ejecutores escriben un trozo a la vez?

## 2

La velocidad del relleno es su número de ejecutores: cada uno mantiene ocupado más o menos un hueco de la base de datos. Demasiados, y el relleno se queda con los huecos que necesita el tráfico de la mañana. Demasiado pocos, y no cumple sus 6 horas. Calcula el ritmo más lento que aún termina a tiempo con margen, y dale exactamente esos ejecutores.

## 3

Ejecuta el relleno en una tarjeta de lotes Apache Spark en Amazon EMR con 2 instancias de los 4 ejecutores por defecto (8 a la vez), conectada al primario PostgreSQL con una arista Query. El camino en vivo es un AWS ALB y 2 Go App Servers sobre el mismo primario, con su concurrencia en 32.
