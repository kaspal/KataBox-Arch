## 1

Tres etapas, tres tipos de servidor: dos GPU y un índice vectorial. En un día normal, ¿cuál está más ocupado? ¿Cuál se llenaría primero con el triple de tráfico? Las GPU son lo más caro, pero eso no las convierte en el límite.

## 2

Una búsqueda sobre 100 millones de vectores en un shard tarda unos 48 ms y ocupa uno de los 16 huecos del shard, así que un shard termina como mucho unas 330 búsquedas por segundo. Un día normal ya usa más o menos la mitad, y el tráfico de temporada son 450 por segundo. Ninguna caché ayuda: cada consulta es distinta. Los shards añaden huecos, y las búsquedas de cada shard van un poco más rápido porque guarda menos vectores. Después revisa los App Servers: ocupan un hueco durante toda la petición, y una búsqueda por foto es lenta.

## 3

Un AWS ALB delante de 4 Go App Servers. Una tarjeta NVIDIA Triton con el Tipo de modelo en Embeddings y otra con el Tipo de modelo en Clasificador, con 1 instancia cada una. Una Base de datos vectorial Qdrant con 3 shards y 100 millones de vectores.
