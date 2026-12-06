## 1

Cuando cierran los colegios, ¿cuántas veces por segundo construye el Results service la página nacional? ¿Hace falta construirla tan a menudo, si cada copia puede tener hasta 5 segundos?

## 2

80 ms de App Server por recarga es barato a 500 recargas por segundo y muy caro a 40 veces eso. Una copia de la página terminada, guardada unos segundos cerca de los lectores, convierte miles de recargas de una página en una construcción cada pocos segundos. Una caché delante de la base de datos no ayuda aquí: el Results service sigue construyendo cada página, y la copia que lee es más antigua que los últimos recuentos.

## 3

Pon una CDN CloudFront con un TTL de 5 s y «Agrupar fallos (protección de estampida)» activado delante de un AWS ALB y del Results service (2 instancias Go, tiempo de servicio 80 ms), que lee de una base de datos PostgreSQL. Haz que el servicio publique los informes de los condados en una cola RabbitMQ, con 2 Workers Celery (tiempo de servicio 10 ms) que los escriben en la base de datos.
