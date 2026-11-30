## 1

Casi todas las peticiones piden el mismo archivo pequeño que se pidió hace un segundo, y solo cambia cuando su dueño sube uno nuevo. ¿Hace falta que el almacenamiento de objetos responda a cada una?

## 2

El almacenamiento de objetos tiene un límite de lecturas que atiende a la vez. Mira lo ocupado que está en un día normal y multiplica las lecturas por 3,5. Pon delante algo que responda las lecturas repetidas cerca del usuario, para que solo la primera lectura de un avatar, y las de los poco vistos, lleguen al almacenamiento.

## 3

Conecta el Client a una CDN (CloudFront) para los avatares, con S3 como origen, y deja un camino aparte para las subidas: Load Balancer, una Upload API en Go, una Queue SQS y unas pocas instancias de Resizers Celery (unas 4 con la concurrencia por defecto de 8). El TTL por defecto de la CDN sirve: un avatar nuevo recibe un nombre de archivo nuevo, así que una copia en caché nunca es incorrecta.
