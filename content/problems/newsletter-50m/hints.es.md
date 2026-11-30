## 1

En el envío semanal, la cola guarda muchos más correos de la newsletter de los que los emisores pueden entregar en un minuto. ¿En qué lugar de esa fila acaba un restablecimiento de contraseña pedido ahora mismo?

## 2

Enviar más rápido no es la salida: el proveedor acepta como mucho 1500 llamadas por segundo, y las que pasan de ahí se rechazan. Dimensiona los emisores para quedarte por debajo del límite, y cambia el orden: el correo transaccional debería tomarse antes que cualquier correo de la newsletter que ya esté esperando.

## 3

Usa una Queue de RabbitMQ con priority activado: los correos de la newsletter son masivos, así que cada correo transaccional se despacha por delante de ellos. Publica los dos tipos en ella (la Mail API y un trabajo de newsletter en Airflow que se dispara cada segundo), y consúmela con 7 instancias de Mail senders Celery con una concurrencia de 64. Eso entrega unos 1300 correos por segundo, por debajo del límite del proveedor.
