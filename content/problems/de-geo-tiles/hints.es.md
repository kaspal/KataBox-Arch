## 1

Pueden fallar dos cosas distintas: el renderizado puede llegar tarde, y el mapa puede ir lento. Para el renderizado, busca la tarea más grande: 360 s de trabajo en un solo ejecutor, frente a un plazo de 300 s. Para el mapa, pregúntate a qué espera la carga de una tesela cuando no hay nada entre las apps y el bucket.

## 2

Más nodos no acortan una tarea; "Salting (dividir tareas calientes)" sí. Divide las celdas más grandes en piezas de unas pocas decenas de segundos, y la duración del renderizado pasa a ser el trabajo total dividido entre los ejecutores. Para las teselas, una CDN responde las populares con su propia copia, así que la velocidad del bucket solo importa para los pocos fallos. Su TTL decide cuántos fallos hay: aquí lo mejor es el más largo que permite el enunciado.

## 3

Un Cliente (500 peticiones/s) llama a una CDN Amazon CloudFront (TTL 600 s, "Agrupar fallos (protección de estampida)" activado) conectada con HTTP a una tarjeta de Almacenamiento de objetos Amazon S3. Una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 5 instancias (4 ejecutores por nodo) y "Salting (dividir tareas calientes)" a 16 está conectada con Query al mismo bucket.
