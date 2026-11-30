## 1

Cuenta huecos de runner, no builds. ¿Cuántos builds corren a la vez en una tarde normal, y cuántos a las 10 de la mañana, cuando llegan cinco veces más? Un grupo dimensionado para la tarde no tiene dónde poner la diferencia salvo en la cola.

## 2

Dos cosas, y necesitas las dos. El grupo tiene que crecer para la mañana y volver a encogerse después, que es para lo que sirve un Autoscaling group. E incluso un grupo crecido no puede compilar todas las pull requests a la vez dentro del presupuesto, así que decide quién espera: los builds de main nunca deberían quedar detrás de un montón de pull requests.

## 3

Mantén el host de Git, una API de CI en Go y una Queue RabbitMQ, y activa "Live before bulk (priority)" en la Queue. Pon los runners (un Worker Celery, 12 instancias, concurrencia 4, tiempo de servicio 5000 ms) en un AWS Auto Scaling group con un mínimo de 8, un máximo de 20, el objetivo por defecto del 60 % y un retardo de escalado de 5 s.
