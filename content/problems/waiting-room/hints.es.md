## 1
Cuando se abre la venta, muchas más personas pulsan Comprar en un segundo de las que la base de datos puede cobrar en un segundo. Ningún diseño hace la base de datos más rápida que eso. ¿Qué debería pasarles a todos los que no puede atender ahora mismo?

## 2
No dejes que la multitud llegue a la base de datos. Pon a cada comprador en una fila y díselo enseguida; luego deja que unos workers saquen compradores del principio de la fila, nunca más a la vez de los que la base de datos puede ejecutar. Con pocos workers la fila no se vacía nunca; con demasiados, la base de datos vuelve a rechazar pagos. Haz la fila lo bastante profunda para que quepan todos los que llegan en la avalancha.

## 3
Pon un AWS ALB delante de 2 Go App Servers que publican cada comprador en una Queue RabbitMQ con un max depth de 500 000. Consúmela con Admission Workers Celery: 3 instancias, concurrencia 32 (96 pagos a la vez, por debajo de los 100 de la base de datos) y un tiempo de servicio de 5 ms. Escriben cada pago en PostgreSQL.
