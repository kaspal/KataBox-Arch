## 1

Cada descarga ocupa un hueco de un App Server hasta que el sitio responde. ¿Cuántos huecos están ocupados a la vez si cada publicación descarga su sitio, y qué le pasa a ese número cuando los sitios tardan 4 segundos en vez de 200 ms?

## 2

Son dos arreglos distintos. La mayoría de las publicaciones son enlaces que alguien ya publicó, así que guarda las vistas previas que descargaste y responde con ellas: salen muchas menos descargas de tus servidores. Y como una vista previa es opcional, no la esperes mucho: un App Server que abandona un sitio lento libera su hueco y muestra el mensaje con un enlace sin más.

## 3

Pon un AWS ALB delante de 4 Go App Servers con un tiempo límite de llamada de 600 ms. Lee las vistas previas de una Redis Cache (2 GB) con un TTL de 3600 s.
