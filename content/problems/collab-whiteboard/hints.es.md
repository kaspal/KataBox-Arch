## 1

60 000 conexiones caben en una sola instancia de pasarela. Entonces, ¿cuál es el trabajo de verdad de las pasarelas: mantener conexiones o enviar actualizaciones? ¿Y qué le pasa a ese trabajo cuando entra más gente en la misma pizarra?

## 2

Cada actualización va a todos los demás de la pizarra. Con n personas en una pizarra, cada persona recibe n − 1 actualizaciones por segundo, y la pizarra entera cuesta n × (n − 1) mensajes por segundo. Un taller que pone 13 personas en una pizarra en lugar de 4 hace que cada conexión reciba 12 actualizaciones por segundo en lugar de 3: cuatro veces los mensajes, con el mismo número de personas. Dimensiona el ritmo de mensajes de las pasarelas para eso, con margen de sobra.

## 3

Pon 3 tarjetas de pasarela Socket.IO de 7 instancias detrás de un AWS NLB: 21 instancias envían hasta 1 050 000 mensajes por segundo. Manda las peticiones por el mismo balanceador de carga a un Board service en Go, que guarda los trazos en PostgreSQL y los publica en un Redis Pub/Sub, consumido por un servicio de reenvío en Go.
