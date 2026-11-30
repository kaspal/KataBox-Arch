# Búsqueda de logs

## El producto

Llevas la búsqueda de logs de un equipo de ingeniería de unos cientos de personas. Cada servidor envía sus líneas de log nuevas en lotes, y cada lote tiene que indexarse para que los ingenieros puedan buscar en él: «todos los errores del servicio de pagos en los últimos diez minutos». La búsqueda solo sirve si está al día. Cuando algo se rompe, los ingenieros buscan lo que acaba de pasar, y una línea que todavía no está en el índice es como si no existiera.

Los días difíciles son los de un despliegue erróneo. Los servicios rotos escriben muchos más logs de lo normal, y en ese mismo momento todo el mundo abre la página de búsqueda para averiguar por qué.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 800 peticiones/s |
| Peticiones de indexación | 95 % de las peticiones |
| Latencia p95 (los lotes se miden hasta que se pueden buscar) | 1 s o menos |
| Errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 2000 $ al mes |
| Lotes perdidos | Ninguno |

El día de un despliegue erróneo, el p95 puede subir hasta 10 s: incluso entonces, una línea nueva tiene que poder buscarse en menos de 10 segundos.

## El tráfico

Los servidores y los ingenieros llegan a tus App Servers, normalmente a través de un balanceador.

- **Indexar un lote de líneas de log** (95 %). Un App Server, el Collector, publica el lote en un stream y responde al momento. Un Worker, el Indexer, toma el lote del stream y lo escribe en un índice de búsqueda (Search). La latencia se mide hasta que el lote está en el índice, no hasta que responde el Collector. Cuando termina una prueba, cada lote que aún no se ha indexado cuenta con la edad que tenga en ese momento.
- **Buscar en los logs** (5 %). Un App Server pide al índice de búsqueda las líneas que coinciden.

Una tarjeta Search divide su índice en shards. Cada lote y cada búsqueda caen en un shard, elegido por su clave, y cada shard tiene sus propios servidores. Una segunda tarjeta Search conectada con Replicate es una réplica: las búsquedas se reparten entre las dos tarjetas, y cada escritura va a la primera.

No intervienen proveedores externos.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.
- **Todo el mundo busca a la vez**: seis veces las búsquedas habituales, durante toda la prueba.

Hay una prueba oculta más, de la que solo ves el nombre: **Un despliegue erróneo inunda los logs**. Tu diseño tiene que superar las tres.
