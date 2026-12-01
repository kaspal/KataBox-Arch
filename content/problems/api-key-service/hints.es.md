## 1

Cada llamada a la API necesita comprobar una clave, y una clave cambia quizá una vez en meses. ¿Qué le pasa a la base de datos cuando el número de llamadas se triplica durante medio minuto?

## 2

Guarda las respuestas recientes en una Cache, para que la mayoría de las comprobaciones no lleguen a la base de datos. Después piensa cuánto puede vivir una clave en caché: cada segundo de TTL es un segundo en que una clave revocada aún puede aceptarse.

## 3

Pon un Load Balancer delante de un App Server Go con 8 instancias. Haz que lea primero una Cache Redis, con el TTL bajado a 5 segundos, y que recurra a una sola base de datos PostgreSQL. Un TTL de 30 segundos ya deja pasar demasiadas claves revocadas cuando se revocan muchas a la vez.
