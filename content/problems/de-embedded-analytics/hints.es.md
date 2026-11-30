## 1

En un almacén de datos se acaban dos cosas: los huecos y la velocidad de escaneo. Un mosaico pequeño apenas escanea nada, pero ocupa un hueco durante al menos los 300 ms de sobrecarga. Cuenta las dos cosas para el día normal: ¿cuántos huecos están ocupados a la vez, y cuántos GB llegan por segundo? Luego multiplica por tres.

## 2

La mayoría de los mosaicos repite una consulta que ya se ejecutó desde la última carga. Asegúrate de que el almacén responde esas consultas desde su caché de resultados. Para los huecos, la Concurrencia por instancia deja que una instancia ejecute más consultas a la vez sin costar más; la velocidad de escaneo solo crece con las instancias. Los mosaicos del comercio más grande son pocos pero pesados: necesitan velocidad de escaneo, no huecos.

## 3

Un Almacén de datos Snowflake con 2 instancias, Concurrencia por instancia 32 y la Caché de resultados activada, detrás de 2 Servidores de aplicaciones Go y un AWS ALB.
