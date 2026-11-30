# Solución comentada

## Adónde va la carga

A 4000 peticiones por segundo, 2800 son visitas al plano de asientos, 1000 son retenciones y 200 son compras. Los planos de asientos son la parte pesada: cada uno es una lectura de 64 KB, y una lectura de ese tamaño en la base de datos tarda más o menos el doble que una pequeña. Cuando sale a la venta una gira de estadios, el tráfico se multiplica por 4 durante 30 segundos: 11 200 lecturas de planos por segundo.

Las retenciones son ligeras, pero compiten. El 30 %, 300 por segundo, son de 20 asientos de primera fila: 15 por segundo para cada asiento. En "Todos pulsan la primera fila" las retenciones se multiplican por 3, y 45 retenciones por segundo llegan a cada uno de esos asientos. Una lectura y una escritura en Redis tardan bastante menos de un milisegundo cada una, pero entre ellas están los viajes de ida y vuelta del App Server, así que a menudo dos retenciones leen "libre" antes de que ninguna escriba.

Además, una retención tiene una vida. Tiene que desaparecer sola a los 10 minutos si el fan no paga, sin que nadie la limpie. Para eso sirve un almacén en memoria con caducidad, y por eso las retenciones nunca tocan la base de datos: la base de datos solo ve las compras.

## El diseño de referencia

Un AWS ALB envía a los fans a 6 Go App Servers. Las retenciones viven en una Redis Cache con un TTL de 600 s y "Escrituras condicionales (comprobar y escribir en un paso)" activado. Los planos de asientos y los pedidos viven en PostgreSQL, conectado con Replicate a una segunda tarjeta PostgreSQL que sirve lecturas. Cuesta unos 989 $ al mes: 520 $ de las dos tarjetas PostgreSQL, 420 $ de los App Servers, 25 $ del ALB y 24 $ de Redis.

Cada decisión resuelve un problema:
- **La retención es un solo paso atómico.** Con escrituras condicionales, la retención es `SET seat:<id> <fan> NX EX 600`: Redis crea la clave solo si no existe, y le da una caducidad de 10 minutos en el mismo comando. Cuando dos fans pulsan el mismo asiento, uno se lo queda y al otro se le dice que acaban de cogerlo. No hay retenciones dobles, ni tarea de limpieza: una retención sin pagar caduca sola.
- **El TTL es la duración de la retención.** Sube de los 300 s por defecto a 600 s porque el enunciado da a los fans 10 minutos para pagar.
- **La réplica se reparte los planos de asientos.** Las lecturas de planos se reparten entre la primaria y la réplica, así que cada una se lleva más o menos la mitad. Las compras siguen yendo a la primaria. Una réplica copia la primaria con unos 50 ms de retraso, así que alrededor del 8 % de las lecturas de planos en una hora normal no ven el último cambio. Eso se acepta: el plano es una pista, y la retención decide.

En "Una hora normal de venta" el p95 es de unos 39,5 ms, sin errores, y cada base de datos está ocupada en torno al 18–19 %. "Sale a la venta una gira de estadios" las sube a alrededor del 45–48 %, con el mismo p95 y sin errores. "Todos pulsan la primera fila" tiene un p95 de unos 35,8 ms y ninguna retención doble.

El ajuste mostró que hacen falta las dos partes de la respuesta para los planos:
- Sin la réplica, ni siquiera 12 App Servers pasan la gira: alrededor de un 19,5 % de errores, porque la única base de datos descarta lecturas.
- Con la réplica pero 4 App Servers, la gira falla con alrededor de un 3,7 % de errores: cada petición ocupa un hueco de un App Server mientras espera su lectura de 64 KB, y 4 servidores se quedan sin huecos.

Para el reto de coste, un diseño de prueba se queda en el 77 % del coste de la referencia, por debajo del objetivo del 80 %. Mantiene la misma forma, las escrituras condicionales y la réplica, con 5 App Servers, un Redis de 0,5 GB y Aurora PostgreSQL en lugar de PostgreSQL en las dos tarjetas de base de datos.

## Por qué falla el primer intento

Un primer intento habitual son los mismos App Servers y Redis con un TTL de 600 s, pero con las escrituras condicionales desactivadas y una sola tarjeta PostgreSQL. La retención lee la clave y, si está vacía, la escribe. Cuesta unos 729 $ al mes y pasa "Una hora normal de venta" con un p95 de unos 39,5 ms. La base de datos ya está ocupada en torno al 37 %.

"Todos pulsan la primera fila" lo rompe. Sus errores son 0, pero 4262 asientos de primera fila quedan retenidos dos veces en un minuto: parejas de fans que leyeron "libre" y los dos escribieron "mío". La prueba no permite ninguno, porque cada uno es un fan al que se le cobra un asiento que otro también está pagando.

"Sale a la venta una gira de estadios" también lo rompe. La única base de datos no puede servir 11 200 lecturas de planos por segundo; los App Servers se llenan esperándola, y fallan alrededor del 25,5 % de las peticiones, con un p95 de unos 349 ms.

La idea es esta: una retención es un bloqueo temporal sobre un asiento. Tómala con un solo comando atómico que además fije su caducidad, en un almacén hecho para claves de vida corta, y deja la base de datos para lo que tiene que durar: el pedido.

## Lo que el simulador deja fuera

La caducidad de la retención no se simula: el TTL decide cuándo desaparece una retención real, pero ninguna prueba espera 10 minutos. Un solo nodo de Redis es un punto único de fallo para todas las retenciones a la venta; la venta de entradas real usa un Redis replicado, y algunos diseños escriben también la retención en la base de datos. Aquí las compras no comprueban que la retención siga siendo del comprador en el momento de escribir, y no hay un proveedor de pagos en la ruta. Las salas de espera que dosifican la entrada de fans a la venta quedan fuera.

## Cosas que probar

- Desactiva las escrituras condicionales en la referencia y ejecuta "Todos pulsan la primera fila". Cuenta las retenciones dobles.
- Quita la réplica de la referencia y ejecuta "Sale a la venta una gira de estadios". Luego añade App Servers y vuelve a ejecutarla.
- Baja los App Servers a 4 y ejecuta la gira con la réplica puesta. Mira qué tarjeta se llena primero.
