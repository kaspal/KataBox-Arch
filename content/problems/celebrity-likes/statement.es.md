# Contadores de «me gusta» a escala de famosos

## El producto

Tienes una app para compartir fotos. Cada publicación muestra cuántos «me gusta» tiene, y el número se mueve mientras la gente mira. La mayoría de las tardes los «me gusta» se reparten entre un millón de publicaciones. Entonces una famosa con cien millones de seguidores publica una foto, y durante la siguiente media hora esa sola publicación se lleva casi la mitad de todos los «me gusta» de la plataforma, y casi la mitad de todas las lecturas de un contador.

Cada «me gusta» se escribe primero en un stream: el stream es el registro duradero de los «me gusta», que otros equipos leen para sus análisis. Unos consumidores leen el registro y mantienen al día el contador de cada publicación. Un «me gusta» aparece en el contador cuando su consumidor lo ha escrito.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 8000 peticiones/s en una tarde cualquiera |
| Latencia p95 | 500 ms o menos, desde un «me gusta» hasta el contador actualizado, y para una lectura del contador |
| Errores | 0,1 % o menos |
| «Me gusta» perdidos | ninguno |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1320 $ al mes |

## El tráfico

- **Dar «me gusta» a una publicación** (25 %, 2000 por segundo). La petición puede pasar por un balanceador de carga y llega a un App Server, que publica el «me gusta» en un stream. Un worker lo consume y escribe el contador de la publicación, ya sea en una caché usada como almacén o en una base de datos. Su latencia se mide hasta que el contador está escrito.
- **Leer el número de «me gusta» de una publicación** (75 %, 6000 por segundo). Un App Server lee el contador, de una caché o de una base de datos.

Hay 1 000 000 de publicaciones. En una tarde cualquiera, unas pocas son más populares que el resto (una popularidad Zipf de 1,0): la publicación más popular se lleva un 7 % de los «me gusta» y de las lecturas. Los dos tipos de petición usan las mismas claves: los «me gusta» de una publicación y las lecturas de su contador van al mismo contador.

En este problema no hay servicios externos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde cualquiera**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Una famosa publica una foto**. Tu diseño tiene que superar las dos.
