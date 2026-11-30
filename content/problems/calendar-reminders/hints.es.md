## 1

En punto, el reloj lanza en unos pocos segundos los recordatorios de las reuniones de toda una hora. El broker puede guardarlos. ¿Qué decide si el último de ellos sigue llegando dentro de 30 s?

## 2

Un grupo de Workers envía a un ritmo fijo: sus huecos divididos por el tiempo que cada envío ocupa un hueco (los 5 ms de preparación más la respuesta del proveedor). Cuenta cuántos recordatorios deja esperando la ráfaga y lo rápido que tiene que vaciarlos el grupo para quedarse dentro de la ventana. Luego mira el otro lado: un grupo que envía más deprisa que las 6000 llamadas por segundo del proveedor recibe rechazos, y cada rechazo gasta uno de los reintentos del mensaje.

## 3

Deja que el Scheduler publique en una RabbitMQ Queue con sus valores por defecto, y dale una sola tarjeta de Celery Worker con 10 instancias, una concurrencia de 32 y un tiempo de servicio de 5 ms. Son 320 huecos, unos 5000 envíos por segundo: lo bastante rápido para vaciar la ráfaga muy dentro de los 30 s, y aún por debajo del límite del proveedor.
