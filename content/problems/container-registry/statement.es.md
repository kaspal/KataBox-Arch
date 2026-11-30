# Registro de contenedores

## El producto

Tu empresa tiene su propio registro de contenedores. Los trabajos de CI suben imágenes nuevas, y 3000 nodos de los clústeres descargan imágenes de él para arrancar contenedores. Una imagen es una lista de capas, y cada capa se guarda como un blob con el nombre de su hash de contenido (su digest). Un blob nunca cambia: una versión nueva de una capa es un blob nuevo con un nombre nuevo. Los nodos descargan los blobs en trozos de 16 MB.

Para descargar una imagen, un nodo pregunta primero al registro a qué manifiesto apunta una etiqueta como `api:prod`. Las etiquetas se mueven, así que esta respuesta puede cambiar en cualquier momento. Después, el nodo descarga cada trozo de cada capa que el manifiesto enumera.

La mayoría de los días son tranquilos. Luego un equipo despliega una imagen nueva en toda la flota, y todos los nodos quieren las mismas capas nuevas en el mismo momento.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico en un día normal | 600 peticiones/s |
| Latencia p95 (hasta que empieza a llegar un trozo) | 300 ms o menos |
| Tasa de errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 3600 $ al mes |

## El tráfico

Hay tres tipos de petición:

- **Descargar un trozo de capa** (80 %, 480 por segundo). La petición pasa por tarjetas de borde opcionales hasta la API del registro, que lee el trozo del almacenamiento de objetos. El registro guarda 3 000 000 de trozos (unos 48 TB). Algunas imágenes son mucho más populares que otras (Zipf 0,9). Un trozo se nombra por su digest y nunca cambia, así que la respuesta se puede cachear.
- **Resolver una etiqueta a un manifiesto** (17 %, 102 por segundo). La API del registro busca la etiqueta en una base de datos. Hay 200 000 etiquetas (Zipf 0,9). La respuesta cambia cuando se mueve una etiqueta, así que no se puede cachear.
- **Subir un trozo de capa** (3 %, 18 por segundo). Un trabajo de CI sube un trozo. La API del registro lo escribe en el almacenamiento de objetos y lo registra en una base de datos.

En este problema no hay servicios externos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día de trabajo normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **3000 nodos despliegan una imagen nueva**. Tu diseño tiene que superar las dos.
