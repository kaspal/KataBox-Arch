# Catálogo de datos

## El producto

Tu empresa tiene datos en muchos sitios: dos almacenes de datos, un lago, una docena de bases de datos de producción. Entre todos suman unas 200 000 tablas. Nadie las conoce todas, así que los analistas pierden horas preguntando en el chat dónde está la tabla de pedidos "buena".

Tú construyes el catálogo de datos: un buscador sobre todas las tablas de la empresa. Un analista escribe unas palabras ("reembolso", "bajas por región") y recibe las tablas que coinciden, con su responsable, su descripción y sus columnas. El catálogo no guarda datos, solo metadatos: nombres, descripciones, nombres de columna y responsables.

Esos metadatos cambian todo el tiempo, así que el catálogo los rastrea. Una planificación reparte las tablas que hay que rastrear, y unos conectores de rastreo preguntan a la API de metadatos de cada fuente (el esquema de información de un almacén de datos, el catálogo de una base de datos) por una tabla cada vez, y guardan lo que averiguan en el catálogo.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico en el pico | 250 peticiones/s: 225 búsquedas y 25 rastreos de tablas por segundo |
| Latencia p95 (búsquedas, y rastreos hasta completar) | 1000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Rastreos perdidos | 0 |
| Presupuesto | 900 $ al mes |

## El tráfico

- **Buscar en el catálogo** (90 %). La búsqueda de un analista puede pasar por un balanceador de carga y llega a tus App Servers, que la ejecutan en un Índice de búsqueda o en la Base de datos SQL donde está guardado el catálogo. Hay unas 2 000 000 de búsquedas distintas, y ninguna es mucho más popular que las demás (una popularidad Zipf de 0,6). Una página de resultados ocupa unos 6 KB.
- **Rastrear los metadatos de una tabla** (10 %). Un Planificador publica la tabla que hay que rastrear en una Cola. Un Conector de datos (Kafka Connect, por ejemplo) la toma de la Cola, pregunta a la API de metadatos de la fuente por esa tabla y escribe la respuesta en el Índice de búsqueda o en la Base de datos SQL. Esta latencia se mide hasta completar: desde que el Planificador reparte la tabla hasta que sus metadatos están guardados.

Dónde se ejecuta la búsqueda importa:
- **En la Base de datos SQL**, unas palabras en cualquier parte de un nombre o una descripción significan `WHERE description LIKE '%reembolso%'`. Un índice normal no sirve con un comodín al principio, así que cada búsqueda lee todas las filas de metadatos: unos 2,5 MB de texto. En el simulador, el tiempo de una Base de datos SQL crece con los datos que lee una consulta, así que una búsqueda tarda unos 200 ms de mediana, cuando una lectura por clave tarda 5 ms. Una tarjeta PostgreSQL ejecuta 100 consultas a la vez.
- **En un Índice de búsqueda**, las palabras se indexaron cuando se escribieron los metadatos, y una búsqueda tarda unos 20 ms de mediana.

Las APIs de metadatos de las fuentes responden en unos 150 ms de mediana, y en 1,2 s en el percentil 99. Un hueco de un conector retiene una tabla desde que la toma hasta que su escritura está guardada, así que el número de rastreos en curso lo limitan los huecos del conector (instancias × concurrencia por instancia).

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día laborable normal**: el tráfico de arriba, en el pico.

Hay dos pruebas más ocultas, y solo ves sus nombres: **Lunes por la mañana: dos veces y media las búsquedas** y **Se conecta un almacén de datos nuevo: cinco veces los rastreos**. Cada una dura 90 s. Tu diseño tiene que pasar las tres.
