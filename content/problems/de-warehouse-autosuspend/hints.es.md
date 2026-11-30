## 1

Calcula la demanda de escaneo en una oleada. 6 consultas por segundo, 0,2 GB cada una, y la mitad respondidas por la Caché de resultados: ¿cuántos GB por segundo tiene que escanear el almacén? Ahora a fin de mes, 3,5 veces eso. ¿Cuántas instancias hacen falta, si una escanea 1 GB/s?

## 2

Necesitas el mismo número de instancias elijas el producto que elijas, así que compara lo que cobra cada uno por la media hora. Redshift y ClickHouse cobran cada minuto. Snowflake cobra solo los minutos que trabaja, más su tiempo de suspensión automática tras cada oleada. Las oleadas ocupan un minuto de cada quince.

## 3

Un Cliente (6 peticiones/s) llama a 2 Servidores de aplicaciones Go conectados con Query a un Almacén de datos Snowflake con 3 instancias. Deja "Suspensión automática tras" en su valor por defecto de 60 s, y el resto de ajustes del almacén en sus valores por defecto.
