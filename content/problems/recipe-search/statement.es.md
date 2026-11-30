# Búsqueda de recetas

## El producto

Llevas un sitio de recetas con unos 2 millones de recetas. El buscador es lo más usado: la gente escribe una palabra, "ajo", "lentejas", "sin horno", y espera una lista de recetas que la mencionen en cualquier parte del título, los ingredientes o los pasos. Las recetas viven en una base de datos PostgreSQL, y un proceso nocturno puede copiarlas a donde quieras, así que los resultados pueden tener un día. Lo que la gente no acepta es un buscador que se queda dando vueltas, o falla, las tardes en que todo el mundo decide qué cocinar.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 600 búsquedas/s |
| Latencia p95 | 800 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Presupuesto | 1000 $ al mes |

## El tráfico

- **Buscar recetas por una palabra** (100 %). La petición puede pasar por un balanceador de carga y llega a tus App Servers. Estos pueden leer primero los resultados de una caché (cache-aside). En un fallo de caché, el App Server hace la búsqueda en un Search Index o en la SQL Database, y la respuesta llena la caché. Hay unas 300 000 búsquedas distintas, y las populares se llevan una gran parte (una popularidad Zipf de 1,0). Una página de resultados ocupa unos 8 KB.

Dónde se hace la búsqueda importa:
- **En la SQL Database**, una palabra en cualquier parte del texto significa `WHERE text LIKE '%ajo%'`. Un índice normal no sirve con un comodín al principio, así que cada búsqueda lee todas las filas: unos 2,5 MB de texto de recetas. En el simulador, el tiempo de una SQL Database crece con los datos que lee una consulta, así que una búsqueda tarda unos 200 ms de mediana, cuando una lectura por clave tarda 5 ms.
- **En un Search Index**, las palabras ya están indexadas, y una búsqueda tarda unos 20 ms de mediana.

Una tarjeta Search Index es un nodo. Su ajuste **replicas** es una nota que el simulador no modela: para tener una segunda copia que siga sirviendo cuando se pierde un nodo, añade otra tarjeta Search Index y une las dos con una arista Replicate. Las lecturas se reparten entre ambas.

No hay servicios externos en este problema.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Una tarde normal**: el tráfico descrito arriba, en su pico.
- **Se cae un nodo de búsqueda**: la primera tarjeta Search Index muere a los 20 s y no vuelve. En esta prueba se permiten hasta un 2 % de errores, y una disponibilidad de hasta el 98 %, mientras las comprobaciones de salud detectan el nodo caído.

Hay una prueba oculta más, de la que solo ves el nombre: **Domingo por la tarde: el triple de búsquedas, de platos nuevos**. Tu diseño tiene que superar las tres.
