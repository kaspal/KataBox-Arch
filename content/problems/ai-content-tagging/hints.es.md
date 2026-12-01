## 1

¿Quién espera a las etiquetas? El usuario espera a que la foto quede guardada, no a las etiquetas. Si las subidas se triplican durante un rato, ¿qué tarjeta se queda sin sitio primero, y qué le pasa a una subida que la está esperando?

## 2

Fotos en curso en la GPU = fotos por segundo × tiempo por foto. Con 250 por segundo y unos 130 ms cada una, son unas 33 de los 64 Huecos de lote. El triple de tráfico necesita unas 100, así que durante un rato la GPU no da abasto. Si el App Server llama él mismo al clasificador, cada subida espera un hueco de la GPU, y los huecos del propio App Server también se llenan. Pon un broker entre la subida y el etiquetado: entonces la ráfaga espera en el broker, y la GPU la va procesando después.

## 3

Pon un AWS ALB delante de 2 Go App Servers que escriben la foto en Amazon S3 y la publican en una Cola RabbitMQ. 2 Celery Workers con 64 huecos cada uno la consumen, llaman a una tarjeta NVIDIA Triton (1 instancia, Tipo de modelo Clasificador) y escriben las etiquetas en DynamoDB. La GPU se queda dimensionada para un día normal.
