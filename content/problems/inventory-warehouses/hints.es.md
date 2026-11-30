## 1

Con un producto muy buscado fallan dos cosas distintas. Su página se lee miles de veces por segundo, y todas esas lecturas son de un solo registro que vive en una sola partición. Y sus pedidos compiten entre sí por las mismas pocas cifras. ¿Cuál de las dos se arregla con más particiones, y cuál no?

## 2

Más particiones reparten muchos registros distintos, pero un registro muy buscado sigue cayendo en una sola partición. Las lecturas que pueden tener unos segundos no tienen por qué llegar a la tabla: respóndelas desde una caché. Las escrituras no se pueden cachear, así que dale a la tabla particiones suficientes para los pedidos de un lanzamiento. Para la carrera, una escritura que solo tiene éxito si la cifra sigue siendo la que leíste (o sigue por encima de cero) deja que solo un pedido se lleve la última unidad.

## 3

Pon un AWS ALB delante de 4 Go App Servers. Lee el stock a través de una Redis Cache con un TTL de 5 s. Usa DynamoDB con 16 particiones y "Escrituras condicionales (comprobar y escribir en un paso)" activado.
