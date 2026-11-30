# Solución comentada

## Adónde va la carga

Con 3000 peticiones/s, unas 2700 son consultas y 300 son escrituras. DNS las reparte entre tres regiones, unas 1000 por segundo en cada una. Un miembro PostgreSQL responde unas 20 000 consultas por segundo, así que un miembro por región tiene espacio de sobra. La capacidad no es el problema.

El problema es dónde viven las copias de un pedido, y cuándo cuenta un commit como hecho:

- **Las lecturas** son rápidas cuando cada región tiene su propio miembro: un App Server lee en su propia región en unos 10 ms.
- **Las escrituras** van todas al primario. Desde otra región son 70 ms en cada sentido.
- **La durabilidad.** Por defecto, un commit se confirma antes de que lo tenga ninguna otra región. Si la región del primario se apaga, los pedidos que confirmó en sus últimos 50 ms no existen en ningún otro sitio.

En esto se diferencia este problema de Sobrevivir a la caída de una región: allí, unas pocas escrituras perdidas tras una conmutación eran aceptables. Aquí un pedido confirmado tiene que sobrevivir.

## El diseño de referencia

Route 53 DNS reparte a los compradores entre tres regiones: us-east, eu-west y ap-south. Cada una tiene un AWS ALB, un App Server Go, la Orders API, con las 2 instancias por defecto, y un miembro PostgreSQL. El primario está en us-east; los miembros de eu-west y ap-south son réplicas conectadas a él con enlaces Replicate, y cada App Server lee del miembro de su propia región. Cuesta unos 1307 $ al mes, de los que DNS se lleva unos 32 $.

La única propiedad que cambia es **`sync`: `quorum`** (por defecto `none`), en los tres miembros, para que el que sea primario espere a una mayoría. Con tres miembros, una mayoría es el primario y una réplica. Un commit se confirma solo cuando lo tiene la réplica más cercana, en otra región: un viaje de ida y vuelta de unos 140 ms.

Ese viaje es el precio, y se nota en el p95. Una escritura desde us-east tarda unos 150 ms. Una escritura desde eu-west o ap-south primero cruza hasta el primario y vuelve, y además espera al quórum: unos 290 ms. Esas escrituras son cerca del 6,7 % de todas las peticiones, más del 5 %, así que el p95 es una de ellas: unos 292 ms, dentro de 450 ms. Las consultas siguen siendo locales, cerca de 10 ms.

«Se apaga la región del primario» pierde us-east en el segundo 30, para siempre, en una ejecución de 120 segundos. Admite un 6 % de errores y un p95 de 1 s, y no se puede perder ningún pedido confirmado. Las peticiones enviadas a us-east fallan hasta que los health checks lo detectan, y las escrituras fallan hasta que una réplica se promueve tras el tiempo de conmutación por defecto de PostgreSQL, 30 segundos. Falla cerca del 3 % de las peticiones, y no se pierde ninguno de los pedidos confirmados: cada uno ya estaba en otra región antes de confirmarse. El nuevo primario sigue teniendo pareja para su quórum, la tercera región, así que los commits siguen.

«Se apaga la región de una réplica» pierde eu-west en su lugar. El primario sigue teniendo ap-south para su quórum, así que los commits no se paran nunca, y solo fallan las peticiones enviadas a eu-west antes de que los health checks lo detecten: cerca de un 0,6 %.

## Por qué falla el primer intento

Un primer intento habitual mantiene los App Servers en tres regiones, pero la base de datos en una: un primario PostgreSQL y un standby, los dos en us-east. Cada consulta desde eu-west y ap-south cruza hasta us-east y vuelve, ocupando un hueco del App Server unos 150 ms, así que esos App Servers necesitan 4 instancias cada uno. Cuesta unos 1467 $ al mes y supera «Un día normal» con un p95 de cerca de 168 ms.

Cuando us-east se apaga, la base de datos se va con ella, primario y standby a la vez. No hay nada que promover, y desde el segundo 30 falla cada petición: cerca de un 75 % de errores en total, y se pierden 17 pedidos confirmados.

El segundo intento es el de Sobrevivir a la caída de una región: un miembro en cada región, con la replicación en su valor por defecto. Cuesta lo mismo que la referencia, 1307 $, su p95 es más bajo, unos 155 ms, y falla cerca de un 3 % cuando us-east se apaga, dentro del límite. Pero se pierden 14 pedidos confirmados: los commits de los últimos 50 ms del primario antiguo, que no tenía ninguna réplica. La conmutación devuelve la disponibilidad; no recupera datos que nunca se copiaron.

Un quórum necesita tres regiones. Con solo dos, el primario y una réplica, el quórum es esa réplica. Cuando cualquiera de las dos regiones se apaga, la que sobrevive no tiene a quién esperar, y cada commit se queda bloqueado hasta que quien llama se rinde, ocupando mientras tanto huecos del App Server: cerca de un 46 % de errores cuando se pierde la región del primario y cerca de un 65 % cuando se pierde la de la réplica.

## Los compromisos

- **Latencia de escritura a cambio de durabilidad.** Cada pedido confirmado cuesta un viaje de ida y vuelta entre regiones. Por eso el objetivo de p95 aquí es 450 ms y no 100 ms.
- **Bases de datos de consenso.** CockroachDB y Spanner lo traen de serie: cada escritura espera a una mayoría de sus réplicas. El simulador lo modela como 70 ms más por escritura cuando el clúster abarca varias regiones, pero solo cuenta un commit como seguro cuando el `sync` de la tarjeta lo hace esperar a una mayoría. Tres nodos CockroachDB con `sync = quorum` superan todas las pruebas, por unos 1946 $ al mes, justo por debajo del presupuesto, con un p95 de cerca de 342 ms.
- **Dónde está el primario.** Las escrituras desde la propia región del primario son rápidas. Si la mayoría de los pedidos vienen de una región, pon allí el primario.

## Lo que el simulador deja fuera

El simulador no permite que las escrituras vayan a un líder local en cada región (varios primarios, o una base de datos que coloca el líder de cada fila cerca de sus usuarios), y no cobra los datos enviados entre regiones. Las respuestas de DNS no se cachean al enrutar.

## Para probar

- Vuelve a poner `sync` en `none` en los tres miembros y ejecuta «Se apaga la región del primario». Cuenta los pedidos perdidos.
- Borra ap-south y ejecuta las dos pruebas ocultas.
- Mueve el primario a eu-west y mira el p95 en «Un día normal».
