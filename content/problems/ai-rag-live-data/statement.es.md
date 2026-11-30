# RAG sobre datos en vivo (frescura)

## El producto

Tu marketplace tiene un asistente de compras. Un comprador pregunta "¿este sofá está en stock en gris, y cuánto cuesta?" y el asistente responde a partir del catálogo de productos: genera el embedding de la pregunta, busca los productos más cercanos en un índice vectorial y hace que un modelo de lenguaje escriba la respuesta a partir de ellos. El catálogo cambia todo el día: los comerciantes cambian precios, niveles de stock y descripciones unas 20 veces por segundo. Una respuesta que cita el precio de ayer es peor que no responder, así que un cambio tiene que llegar al índice del asistente pocos segundos después de que el comerciante lo guarde.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 25 peticiones/s |
| Latencia p95 (preguntas: hasta la respuesta; cambios: hasta que el nuevo vector está en el índice) | 10 000 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Cambios perdidos | ninguno |
| Presupuesto | 60 000 $ al mes |

## El tráfico

- **Un comprador pregunta al asistente por un producto** (20 %). La petición llega a tus Servidores de aplicaciones, que generan el embedding de la pregunta con un modelo de embeddings, buscan en el índice vectorial (los 20 más cercanos) y llaman al modelo de chat. Una pregunta envía unos 1000 tokens (1800 en el p95: la pregunta y los productos encontrados) y recibe unos 100 (220 en el p95).
- **Un comerciante cambia el precio, el stock o la descripción de un producto** (80 %). El Servidor de aplicaciones escribe el cambio en el catálogo de productos, una base de datos SQL, y la pantalla del comerciante lo confirma al hacer commit. Después la base de datos publica el cambio confirmado en un Stream (captura de cambios, CDC). Un consumidor de ese Stream genera el embedding del nuevo texto del producto (unos 400 tokens, 800 en el p95) y escribe el vector en el índice. El tiempo medido va desde que el comerciante guarda hasta que se escribe el vector: así de frescas son las respuestas.

Hay unos 2 millones de productos. El modelo de chat es la API de Claude con sus valores por defecto, salvo que los límites de tu cuenta son 4000 peticiones y 1 000 000 de tokens por minuto (el simulador los aplica a cada tarjeta de API de Claude; el Inspector los muestra sin poder cambiarlos). Los embeddings se ejecutan en tus propias GPU: una tarjeta de Inferencia de modelos Triton con Tipo de modelo "Embeddings". El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay dos pruebas ocultas más, y solo ves sus nombres: **Un gran comerciante importa una nueva lista de precios: seis veces los cambios** y **El stream de cambios cae durante 20 s**. Tu diseño tiene que superar las tres.
