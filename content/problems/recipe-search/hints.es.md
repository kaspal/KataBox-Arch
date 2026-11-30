## 1

¿Cuántas conexiones SQL están ocupadas a la vez si cada búsqueda que falla en la caché pasa 200 ms en la base de datos? Ahora imagina el triple de búsquedas, todas de cosas que nadie buscó hace una hora, así que la caché no tiene ninguna.

## 2

Una búsqueda `LIKE '%palabra%'` hace la misma lectura completa cada vez; más tarjetas de base de datos solo reparten ese trabajo, a 260 $ cada una. Un Search Index ya hizo la lectura de antemano: cada búsqueda le cuesta una décima parte del tiempo. Y una tarjeta Search Index es un nodo, así que prevé un segundo.

## 3

Pon un AWS ALB delante de 2 Go App Servers. Lee los resultados en cache-aside de una Redis Cache y, en un fallo, busca en una tarjeta Elasticsearch Search Index unida por una arista Replicate a una segunda tarjeta Elasticsearch, todo con sus valores por defecto.
