## 1

El día del parche, ¿cuántas veces tiene que enviar el almacenamiento de objetos el mismo trozo? Y si un trozo nunca puede cambiar, ¿cuánto tiempo se puede guardar una copia?

## 2

Una CDN solo ayuda con los trozos que todavía guarda. Con 2 000 000 de trozos, la mayoría se piden solo de vez en cuando: si una copia caduca al cabo de un minuto, la siguiente petición de ese trozo vuelve al almacenamiento de objetos. El almacenamiento de objetos tiene un límite de lecturas que atiende a la vez, y el día del parche multiplica las descargas. Asegúrate de que solo la primera petición de un trozo, y no una cada minuto, llegue a él.

## 3

Conecta los lanzadores solo a una CDN (CloudFront), con S3 como origen de los trozos, y deja que la CDN pase las búsquedas de actualizaciones a un Load Balancer, una Update API en Go y PostgreSQL. Sube el TTL de la CDN a una semana (604 800 s): el nombre de un trozo cambia cada vez que cambian sus bytes, así que una copia en caché nunca es incorrecta, y un archivo corregido llega a los jugadores por el manifiesto nuevo, que no se cachea.
