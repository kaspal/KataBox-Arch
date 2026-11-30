## 1

La imagen de un código no cambia nunca una vez creada, y la misma imagen se carga miles de veces. ¿Cuántas veces hace falta dibujarla de verdad?

## 2

Cada vista que llega a un App Server cuesta una generación y una lectura del almacenamiento de objetos. Pon delante algo que guarde la imagen terminada, cerca de quien la mira, mientras la imagen siga igual: así una multitud repentina mirando un mismo código no te cuesta nada. Deja detrás una capa pequeña de App Servers para los códigos que nadie ha pedido últimamente.

## 3

Conecta los clientes a una CDN CloudFront con un TTL de 604 800 s (7 días, el máximo que permite), luego un AWS ALB, 2 Go App Servers con un tiempo de servicio de 30 ms, y S3. Conecta los clientes solo a la CDN, para que todas las vistas pasen por ella.
