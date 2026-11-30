## 1

Cuando un evento rompe el contrato, ¿quién se entera, y cuándo? Con una Cola normal, el servicio de Pedidos recibe su confirmación y sigue; los workers de facturas fallan el evento tres veces más, y después espera en la cola de mensajes fallidos. ¿Cuántos pedidos son en 30 s, a 300 por segundo, con una cuarta parte rotos?

## 2

Comprueba el contrato al publicar: activa la validación de esquemas de la Cola, para que un evento roto se rechace mientras la petición de Pedidos aún espera su respuesta. Nada ilegible llega al equipo de Facturación. Pero un pedido rechazado es un error, y una cuarta parte de 30 s de pedidos es alrededor del 4 % de la prueba. Un intento que llegue a una instancia de Pedidos que siga con la versión antigua saldría bien.

## 3

Conecta la tienda web a través de un AWS ALB con 2 App Servers Go (el servicio de Pedidos) y 2 Microservicios Generic (la API de Facturación). El servicio de Pedidos publica en una Cola RabbitMQ con "Validar esquemas al publicar" activado y una Cola de mensajes fallidos conectada, consumida por 8 workers de facturas Celery que escriben en una base de datos de Facturación PostgreSQL. Pon los Reintentos de la tienda web en 2.
