# Resultados de la noche electoral

## El producto

Tienes la web de resultados de unas elecciones nacionales. Cada condado envía sus recuentos a medida que los hace, y la web los muestra en una página por condado, por estado y para todo el país. Durante toda la tarde el tráfico es moderado. Después cierran los colegios electorales, y millones de personas abren los resultados y no paran de recargar para ver cómo se mueven las cifras.

Las cifras tienen que estar frescas. Las cadenas de televisión citan la web en directo, así que una página puede ser como mucho 5 segundos más antigua que los recuentos de la base de datos. Ese es todo el margen de antigüedad: una página se construye con los recuentos actuales de la base de datos, y solo de la página terminada se puede guardar una copia, durante 5 segundos como mucho. No hay push: la gente recarga el navegador, y la web responde a cada recarga.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 500 rps |
| Latencia p95 | 300 ms o menos |
| Disponibilidad | 99,9 % o más |
| Tasa de errores | 1 % o menos |
| Lecturas obsoletas | 5 % o menos |
| Copia de una página terminada | 5 s como mucho |
| Presupuesto | 2500 $ al mes |

## El tráfico

Las peticiones llegan a tu Results service, un App Server, a través de un edge si quieres uno.

- **Recargar una página de resultados** (99 %). Construir una página le lleva al Results service unos 80 ms: lee los recuentos de la base de datos y dibuja los totales, los porcentajes y el mapa. Hay 4000 páginas, y las páginas nacional y de los estados grandes se llevan la mayoría de las recargas. Una página terminada se puede cachear, así que una CDN puede servirla.
- **Un condado envía recuentos nuevos** (1 %). El Results service recibe los recuentos nuevos, y se escriben en la base de datos, por el propio servicio o por un Worker detrás de una cola. La latencia se mide hasta que los recuentos quedan escritos. Los condados grandes informan a menudo, así que las páginas más visitadas cambian muchas veces por minuto.

Una lectura es obsoleta cuando se responde con una copia hecha antes de que se escribieran los últimos recuentos de la página: una caché delante de la base de datos, o una réplica de la base de datos que aún no se ha puesto al día. El simulador no cuenta las copias de una CDN, así que la regla de los 5 segundos para ellas te toca cumplirla a ti.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **La tarde antes del cierre de los colegios**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Cierran los colegios electorales**. Tu diseño tiene que superar las dos.
