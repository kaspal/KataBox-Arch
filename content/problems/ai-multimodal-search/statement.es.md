# Búsqueda multimodal

## El producto

Tienes el buscador de un gran mercado de segunda mano con 100 millones de anuncios. Los compradores pueden escribir lo que quieren («sillón de terciopelo verde») o subir una foto de algo que les gusta. Un modelo codificador convierte cualquiera de los dos tipos de consulta en un vector, en el mismo espacio que las fotos y los títulos de los anuncios. Tu servicio encuentra los 100 anuncios cuyos vectores están más cerca, y después un modelo pequeño de reordenación puntúa esos 100 frente a la consulta y los devuelve en el nuevo orden. Casi cada consulta es distinta de todas las demás: no hay consultas populares que merezca la pena cachear.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 150 búsquedas/s |
| Latencia p95 | 700 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Presupuesto | 3400 $ al mes |

## El tráfico

Los dos tipos de petición siguen el mismo camino. La petición puede pasar por un balanceador de carga y llega a tus App Servers. El App Server llama a una tarjeta de Inferencia de modelos con el Tipo de modelo en Embeddings (el codificador), después a una Base de datos vectorial y después a una tarjeta de Inferencia de modelos con el Tipo de modelo en Clasificador (el reordenador). Un App Server conserva su hueco durante toda la petición.

- **Buscar en el catálogo con palabras** (70 %). La consulta tiene unos 20 tokens (60 en el p95).
- **Buscar en el catálogo con una foto** (30 %). La foto son unos 600 tokens de fragmentos de imagen (1000 en el p95). El reordenador compara los 100 candidatos con la propia foto, así que también lee esos tokens.

Ejecuta los dos modelos en NVIDIA Triton. Una instancia de Triton cuesta 734 $ al mes y trabaja con 64 peticiones a la vez. Una consulta de texto le lleva unos 10 ms; una foto, unos 130 ms.

Pon «Vectores (millones)» en 100 en tus tarjetas de Base de datos vectorial, y deja el Tiempo de servicio en su valor por defecto. Cada búsqueda pide los 100 vecinos más cercanos. En el simulador, una búsqueda tarda más cuantos más vectores tiene cada shard y cuantos más vecinos pide, y un poco más cuantos más shards hay. Cada shard ejecuta 16 búsquedas a la vez, y una consulta dada va siempre al mismo shard. Con 100 millones de vectores en un shard, una búsqueda tarda unos 48 ms. Cada shard cuesta 260 $ al mes.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Compras de temporada (×3 todo el día)** y **La búsqueda por foto se hace viral**. Tu diseño tiene que superar las tres.
