## 1

Cuenta lo que aguanta el modelo: 400 000 tokens por minuto son unos 6700 por segundo, y una pregunta usa unos 480. Eso son unas 14 preguntas por segundo para los 1000 sitios juntos. ¿Cuántas llegan en un día normal, y qué les pasa a las demás si un solo sitio empieza a enviar 30 por segundo?

## 2

El script del widget es el mismo archivo para todos los visitantes de un sitio: sírvelo desde el borde, no desde tus servidores. La mayoría de las preguntas significa lo mismo que una anterior, pero con otras palabras, así que compáralas por su significado. Y da a cada clave de sitio su propia asignación pequeña antes del Servidor de aplicaciones, por encima de lo que envía tu sitio real con más tráfico, para que una clave solo pueda gastar su parte del modelo.

## 3

Pon una CDN CloudFront delante de un bucket de Amazon S3 para el script. Envía las preguntas a través de un Limitador de tasa Token bucket en Redis con un Límite de 4 por segundo y una Ráfaga de 40, hacia Servidores de aplicaciones Go (2 instancias) que leen una Caché Redis con Modo "Semántica (casi repetidas)" y llaman a una tarjeta de Inferencia de modelos API de Claude con sus valores por defecto.
