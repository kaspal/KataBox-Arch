## 1

Haz la lista de cada tarjeta que guarda un evento de viaje en bruto: el stream en el que se publica y el lago en el que se escribe. Cada una tiene que estar en una región con la etiqueta `eu`. Luego busca la única tarjeta que el grupo insiste en tener en EE. UU. ¿Qué tiene que viajar entre las dos, y qué no puede viajar?

## 2

No copies los eventos a la región central para agregarlos allí: la copia es la infracción. Ejecuta todo el pipeline en bruto en una región de la UE, y ejecuta también allí el resumen de cada hora, junto al lago. Así las tareas del resumen solo escriben en el almacén de EE. UU. los KPI por ciudad. Dimensiona el Procesador de streams para el pico de la tarde: unos 2000 eventos por segundo, cada uno ocupando un hueco unos 60 ms, y da al stream más particiones que huecos.

## 3

Un Cliente llama a un AWS ALB en una región con la etiqueta `eu`, delante de 2 Servidores de aplicaciones Go que publican en un Stream Apache Kafka con 256 particiones. Un Procesador de streams Apache Flink con 40 instancias lo consume y escribe con Query en una Tabla lakehouse Apache Iceberg, todo en esa región. Una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 1 instancia, en la misma región de la UE, está conectada con Query al lago y con Query a un Almacén de datos Snowflake en una región con la etiqueta `us`. El Cliente también llama a un AWS ALB en la región de EE. UU., delante de 2 Servidores de aplicaciones Go conectados con Query al almacén.
