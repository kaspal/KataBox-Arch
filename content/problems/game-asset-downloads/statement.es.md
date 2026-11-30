# Descargas de recursos de juegos

## El producto

Llevas el servicio de descargas que hay detrás del lanzador de una tienda de juegos. La tienda vende unos 300 juegos, y los archivos de cada juego se dividen en trozos de 8 MB: 2 000 000 de trozos, unos 16 TB en total. Cuando un jugador instala un juego o un parche, el lanzador pregunta primero a tu Update API qué trozos necesita la nueva versión, y luego descarga los trozos que todavía no tiene.

Un trozo nunca cambia una vez publicado. Un parche que corrige un archivo publica el archivo corregido como trozos nuevos, con nombres nuevos (cada nombre es un hash de los bytes del trozo), y el manifiesto de la nueva versión apunta a ellos. Solo cambian los manifiestos, y viven en una base de datos detrás de la Update API.

La mayoría de las tardes son tranquilas. El día que un juego grande publica un parche, millones de jugadores empiezan la misma descarga en pocas horas, y una descarga que se atasca es lo primero de lo que hablan en las redes.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 3000 peticiones/s |
| Latencia p95 | 200 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 11 000 $ al mes |

## El tráfico

Hay dos tipos de petición:

- **Descargar un trozo de archivo** (97 % de las peticiones, 2910 por segundo). Pasa por tarjetas de borde opcionales hasta el almacenamiento de objetos, que guarda todos los trozos. Unos pocos trozos, los de los parches más recientes de los juegos más jugados, se piden mucho más que el resto (una popularidad Zipf 0,9 sobre los 2 000 000 de trozos). La respuesta se puede cachear: puede servirla una CDN.
- **Buscar actualizaciones** (3 %, 90 por segundo). Pasa por tarjetas de borde opcionales hasta la Update API, un App Server, que lee el manifiesto de la versión en una base de datos. Hay unos 20 000 manifiestos (juegos, plataformas y ramas).

El almacenamiento de objetos responde una lectura en unos 50 ms de mediana, con una cola más lenta.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Día de parche**. Tu diseño tiene que superar las dos.
