# Solución comentada

## Adónde va la carga

Cada búsqueda hace tres llamadas seguidas: el codificador, la búsqueda vectorial y el reordenador.

Las dos etapas de modelo son baratas por consulta de texto y caras por foto. En Triton una llamada tarda unos 5 ms en empezar y lee 5000 tokens por segundo: unos 9 ms para una consulta de texto de 20 tokens, unos 125 ms para una foto de 600 tokens (el reordenador añade unos pocos ms para su respuesta de un token). Con 150 búsquedas por segundo, las 105 consultas de texto mantienen ocupado más o menos 1 hueco de cada GPU y las 45 de foto unos 6. Las fotos son el 30 % de las búsquedas y en torno al 85 % del trabajo de las GPU, y aun así cada GPU solo está ocupada en torno al 11 %.

La búsqueda vectorial es la etapa que se agota primero. En el simulador una búsqueda cuesta los 2 ms de tiempo de servicio de la tarjeta, por 1 + log2 de los vectores por shard en millones, por √(vecinos ÷ 10), por 1 + 0,15 ln(shards). Con 100 millones de vectores en un shard y 100 vecinos: 2 × (1 + 6,6) × 3,2 ≈ 48 ms. Un shard ejecuta 16 búsquedas a la vez, así que termina como mucho unas 16 ÷ 0,048 ≈ 330 búsquedas por segundo, menos cuando cuenta la cola lenta. No se puede cachear nada delante: las consultas no se repiten.

Las pruebas ocultas superan eso:

- **«Compras de temporada (×3 todo el día)»** envía 450 búsquedas por segundo durante toda la prueba.
- **«La búsqueda por foto se hace viral»** multiplica solo las búsquedas por foto por 6: 270 búsquedas por foto y 105 de texto por segundo, 375 en total, y unas cinco veces el trabajo normal de las GPU.

## El diseño de referencia

Un AWS ALB envía las búsquedas a 4 Go App Servers. Estos llaman a una tarjeta NVIDIA Triton con el Tipo de modelo en Embeddings (1 instancia), a una Base de datos vectorial Qdrant con 3 shards y 100 millones de vectores, y a una tarjeta NVIDIA Triton con el Tipo de modelo en Clasificador (1 instancia).

- **3 shards.** Cada shard guarda unos 33 millones de vectores, así que una búsqueda tarda unos 2 × (1 + 5,1) × 3,2 × 1,16 ≈ 45 ms, y la tarjeta tiene 48 huecos: unas 1070 búsquedas por segundo. Los shards van sobre todo de huecos: partir el índice en tres hace cada búsqueda solo un 7 % más rápida, pero triplica cuántas se ejecutan a la vez.
- **4 App Servers** (2 por defecto). Un App Server ocupa su hueco durante toda la petición, unos 0,3 s en una búsqueda por foto. Con 2, los App Servers estaban ocupados en torno al 75 % en la prueba de fotos; con 4, en torno al 38 %.
- **1 instancia por tarjeta de GPU.** Cada GPU está ocupada en torno al 57 % en la prueba de fotos, la más exigente para ellas. Una segunda instancia añadiría 734 $ al mes por un margen que nadie usa.

Cuesta unos 2553 $ al mes: 734 $ cada tarjeta Triton, 780 $ los tres shards, 280 $ los App Servers y 25 $ el ALB. En un día normal el p95 es de unos 409 ms, el índice vectorial está ocupado en torno al 17 % y no hay errores.

En las compras de temporada el índice está ocupado en torno al 50 %, las GPU en torno al 32 %, y el p95 se queda en unos 409 ms sin errores. Cuando la búsqueda por foto se hace viral, las GPU están ocupadas en torno al 57 % y el índice en torno al 42 %; el p95 sube a unos 470 ms, porque una parte mayor de las búsquedas son búsquedas por foto, que son lentas, y no hay errores.

Con 2 shards (2293 $) también se superan todas las pruebas, con el índice ocupado en torno al 78 % en la prueba de temporada: funciona, con poco margen para un día más cargado. Para el reto de coste, la búsqueda de pruebas no encontró nada por debajo del 84 % del coste de la referencia (2153 $). Este problema no tiene reto de coste.

## Por qué falla el primer intento

El primer intento es el mismo diseño con la Base de datos vectorial en su shard único por defecto. Cuesta unos 2033 $ y supera un día normal: el único shard está ocupado en torno al 54 %, y el p95 es de unos 417 ms sin errores. Las GPU, casi tres cuartos de la factura, están ocupadas en torno al 11 %.

En las compras de temporada, 450 búsquedas por segundo se encuentran con un shard que termina unas 330 como mucho. Su cola se llena y se rechazan búsquedas: falla en torno al 37,8 % de las búsquedas (el shard descarta unas 10 200), con un p95 de unos 868 ms. Cuando la búsqueda por foto se hace viral, 375 búsquedas por segundo hacen lo mismo: falla en torno al 25,7 %. Las GPU no se acercan a llenarse en ninguna de las dos pruebas.

La idea es esta: en un pipeline de codificar, recuperar y reordenar, la etapa más cara no es por fuerza la que lo limita. A este tamaño el índice es un servidor con un número fijo de huecos de búsqueda, y con consultas que nunca se repiten, más shards son la única forma de tener más.

## Lo que el simulador deja fuera

No juzga la calidad de la búsqueda: no se simulan la exhaustividad con 100 vecinos, lo bien que un codificador coloca fotos y palabras en el mismo espacio ni si el reordenador ordena bien los resultados. El tiempo de búsqueda es una decisión de modelado (una fórmula sobre vectores por shard, vecinos y shards), no una medida de Qdrant. Las bases de datos vectoriales reales suelen enviar cada consulta a todos los shards y combinar los resultados; aquí cada consulta va a un shard. No se simulan la construcción de índices, la memoria, la cuantización, los filtros (precio, ubicación) ni los anuncios que se añaden o se quitan. En el simulador una llamada a un modelo lee los mismos tokens en cada paso de modelo, así que el reordenador lee la foto igual que el codificador.

## Para probar

- Pon la referencia en 1 shard y ejecuta «Compras de temporada (×3 todo el día)». Mira qué tarjeta se llena.
- Dale al primer intento una segunda instancia en las dos tarjetas Triton y vuelve a ejecutar la prueba de temporada. ¿Qué compraron esos 1468 $?
- Devuelve los App Servers a 2 y ejecuta «La búsqueda por foto se hace viral». ¿Cuánto se ocupan, y por qué las búsquedas por foto ocupan los huecos más tiempo?
