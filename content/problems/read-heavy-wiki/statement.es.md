# Wiki con muchas lecturas

## El producto
Llevas una gran wiki comunitaria: un millón de artículos, escritos y corregidos por voluntarios. Casi todos los que la visitan solo leen. La mayoría de los lectores no ha iniciado sesión, y todos ellos ven la misma página para un artículo. Los lectores con sesión iniciada ven en la página sus propios menús, su lista de seguimiento y sus ajustes, así que una copia compartida de la página entera no les sirve, pero el texto del artículo también es el mismo para ellos.

Un artículo ocupa unos 48 KB de texto, guardado en una base de datos SQL. Cuando un editor guarda un cambio, el texto nuevo va a la primaria de la base de datos. Los lectores esperan ver el cambio enseguida: un editor que guarda y recarga no debe ver el texto antiguo, ni tampoco nadie más. La wiki pide a la CDN que descarte la copia de un artículo cada vez que cambia, así que una copia en el borde nunca muestra una página antigua durante mucho tiempo.

## Lo que debes cumplir
| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 4000 peticiones/s |
| Lecturas | 99,8 % de las peticiones |
| Latencia p95 | 150 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Lecturas obsoletas | 2 % o menos |
| Presupuesto | 14 000 $ al mes |

## El tráfico
Cada petición puede pasar por componentes de borde, como una CDN y un balanceador de carga, y luego llega a un App Server de la wiki.
- **Leer un artículo, anónimo** (85,8 %). El App Server puede mirar en una caché y luego lee el artículo de la base de datos SQL. La página es la misma para todos los lectores anónimos, así que se puede cachear en el borde.
- **Leer un artículo, con sesión iniciada** (14 %). Las mismas lecturas, pero la página se construye para un solo lector, así que no se puede cachear en el borde.
- **Guardar una edición** (0,2 %). El App Server escribe el texto nuevo en la primaria de la base de datos SQL, y luego puede escribirlo en una caché.

Hay 1 000 000 de artículos, y los famosos se llevan la mayoría de las lecturas (una popularidad Zipf de 1,0); también son los que más se editan. Una lectura es obsoleta cuando devuelve el texto de un artículo anterior a su última edición guardada. Las lecturas obsoletas se cuentan donde responde tu caché o tu base de datos; las copias de la CDN no se cuentan, porque la wiki las descarta en cada edición.

## Las pruebas
Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:
- **Una tarde normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Muere una persona famosa** y **Los editores corren a actualizar la noticia**. Tu diseño tiene que superar las tres.
