# Servicio de avatares

## El producto

Llevas las fotos de perfil de una red social. Cada elemento del feed, cada comentario y cada mensaje de chat muestra el avatar de su autor, así que una sola página pide docenas. Cada avatar es una imagen pequeña de unos 8 KB, y solo cambia cuando su dueño sube uno nuevo. Las subidas son raras: alguien elige una foto de 1 MB, y un Worker la recorta y la redimensiona a los tamaños pequeños que muestra la app.

La gente ve avatares en cada pantalla que abre. Si los avatares cargan despacio, o fallan, toda la app parece rota.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 6000 peticiones/s |
| Lecturas de avatares | 99 % de las peticiones |
| Latencia p95 | 200 ms o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 24 000 $ al mes |
| Subidas perdidas | Ninguna |

## El tráfico

- **Mostrar un avatar** (99 %). La app pide una imagen de avatar. Hay 10 millones de avatares, y unos pocos, los de la gente que más publica y más chatea, se piden mucho más que el resto (una popularidad Zipf 1.0). Las imágenes viven en el almacenamiento de objetos, y la respuesta se puede cachear: puede servirla una CDN, o puede responder la petición el propio almacenamiento de objetos.
- **Subir un avatar nuevo** (1 %). La subida pasa por un componente de borde, como un Load Balancer, y llega a la Upload API, un App Server. Esta escribe el original de 1 MB en el almacenamiento de objetos y publica un trabajo de redimensionado en un broker. Un Worker toma el trabajo, redimensiona la foto y vuelve a escribir las imágenes pequeñas en el almacenamiento de objetos. Este tipo se mide hasta completar, hasta que las imágenes pequeñas quedan guardadas.

El almacenamiento de objetos responde una lectura en unos 50 ms de mediana, con una cola más lenta.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **La hora punta de la mañana (×3,5 durante 20 s)** y **Una CDN nueva empieza vacía**. Tu diseño tiene que superar las tres, con menos del 0,1 % de errores.
