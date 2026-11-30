## 1

En un día normal salen 60 correos por segundo, muy por debajo de los 100 del proveedor. ¿Qué les pasa a las altas de un segundo en el que se dan de alta 120 personas, y el proveedor solo acepta 100?

## 2

El límite del proveedor es un dato que no puedes cambiar, pero el correo puede esperar un poco. Entrégalo a una cola, y la avalancha espera allí en vez de fallar. Después mira quién llama al proveedor: los Workers envían tan rápido como les dejan sus huecos. Si sus huecos pueden enviar más de 100 por segundo, las llamadas de más se rechazan, se reintentan unas pocas veces y se abandonan.

## 3

Conecta los App Servers a una cola RabbitMQ, y haz que unos Mailers Celery la consuman y llamen al proveedor. Un mensaje ocupa un hueco de Mailer durante unos 0,4 s (su propio trabajo más la respuesta del proveedor), así que 32 huecos envían como mucho unos 84 por segundo: por debajo del límite, y por encima de los 60 por segundo de un día normal. 2 instancias con concurrencia 16 dan eso. Para lo demás bastan 2 Go App Servers detrás de un AWS ALB y una tarjeta PostgreSQL.
