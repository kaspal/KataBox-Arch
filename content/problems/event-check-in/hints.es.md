## 1

Cuando se abren las puertas, escanea a la vez el triple de asistentes. Cuenta lo que le cuesta cada asistente a la base de datos: una lectura para la comprobación, y después una lectura y una escritura para el acceso. Y piensa en qué pasa cuando dos copias de un mismo código llegan a dos torniquetes en el mismo momento.

## 2

Las entradas válidas de esta noche se conocen antes de abrir las puertas, y casi no cambian, así que las comprobaciones pueden salir de memoria en lugar de la base de datos. Pero cada entrada se escanea una sola vez: una caché que guarda una entrada unos minutos tras un fallo nunca recibe una segunda consulta de ella. Tiene que guardar todas las entradas durante toda la noche. El acceso es el único paso que tiene que ser exacto: una escritura que solo marca la entrada como usada si aún no lo está deja entrar a una copia y rechaza las demás.

## 3

Pon un AWS ALB delante de 4 Go App Servers. Añade una Redis Cache con sitio para los 3 millones de entradas (4 GB) y un TTL de 12 horas (43 200 s). En la tarjeta de PostgreSQL, activa "Escrituras condicionales (comprobar y escribir en un paso)".
