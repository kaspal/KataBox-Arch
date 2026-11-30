# Solución comentada

## Adónde va la carga

Casi todo el tráfico son escrituras: 9600 actualizaciones de posición por segundo frente a 400 lecturas. Cada escritura es diminuta, unos cientos de bytes, y cada una sustituye al último valor de su pedido. Nadie lee una posición antigua, y el historial se guarda en otro sitio. Así que el almacén tiene que aceptar muchas sobrescrituras pequeñas, y rápido. No necesita filas duraderas, índices ni transacciones.

La otra mitad es la entrega. 40 000 clientes siguen cada uno a un repartidor, y cada uno recibe una posición nueva cada 4 segundos: 40 000 ÷ 4 = 10 000 envíos por segundo. Cada actualización va exactamente a una conexión. Eso es fácil para los gateways: dos instancias de Socket.IO aguantan hasta 200 000 conexiones y envían 100 000 mensajes por segundo con sus ajustes por defecto.

La prueba oculta lo multiplica todo por 2,5 durante 30 segundos: 24 000 escrituras y 25 000 envíos por segundo.

## El diseño de referencia

El Client pasa por un AWS ALB. Las actualizaciones de posición y las aperturas de la pantalla llegan a 4 Go App Servers, que escriben cada posición en una Redis Cache usada como almacén y la leen de ahí. Las conexiones WebSocket de los clientes pasan por el mismo ALB hasta una tarjeta Socket.IO WebSocket Gateway con sus 2 instancias por defecto. No hay base de datos SQL.

Cuesta unos 451 $ al mes: 280 $ los App Servers, 140 $ el gateway, 25 $ el ALB y 6 $ Redis. «Una cena entre semana» tiene un p95 de unos 15,3 ms, con los App Servers ocupados un 28 % y Redis un 11 %. Todos los clientes siguen conectados.

«Lluvia un viernes por la noche» pasa sin errores y con el mismo p95 de unos 15,3 ms. Los App Servers llegan a estar ocupados un 49 % y Redis un 19 %. Una escritura en memoria tarda unos 0,01 ms, así que apenas mantiene el hueco del App Server más allá de su propio trabajo.

Dos propiedades cambian respecto a su valor por defecto:
- **4 instancias de App Server** (por defecto, 2). Con 2, la avalancha llena todos los huecos: falla un 20,5 % de las peticiones.
- **0,5 GB de memoria en Redis** (por defecto, 2 GB). 40 000 posiciones de 0,2 KB son unos 8 MB, así que con el valor por defecto se pagaría memoria que nadie usa.

Para el reto de coste, un diseño de prueba se queda en el 69 % del coste de la referencia, por debajo del objetivo del 70 %. Mantiene la misma forma con menos margen: 3 App Servers y una sola instancia del gateway.

## Por qué falla el primer intento

El primer intento obvio guarda las posiciones donde viven los pedidos: la misma entrada y el mismo gateway, 4 Go App Servers, y PostgreSQL tanto para las escrituras como para las lecturas. Cuesta unos 705 $ y supera «Una cena entre semana» con un p95 de unos 24,6 ms, pero PostgreSQL ya está ocupado un 64 % y los App Servers un 53 %.

«Lluvia un viernes por la noche» falla con un 26,5 % de errores y un p95 de unos 155 ms. PostgreSQL llega a estar ocupado un 82 % y su cola crece. Cada App Server mantiene su hueco hasta que responde su escritura, así que las escrituras lentas atan la capa de App Servers, que se queda sin huecos y descarta peticiones.

Partir PostgreSQL en 2 shards no lo arregla. Cuesta unos 965 $, por encima del presupuesto, y sigue fallando la avalancha con un 17,3 % de errores: la base de datos solo está ocupada un 46 %, pero cada escritura sigue reteniendo un hueco de App Server durante milisegundos en vez de microsegundos.

La idea es esta: un flujo de sobrescrituras pequeñas en el que solo importa el último valor va en memoria, no en una base de datos pensada para guardar cada fila. Y cuando cada actualización tiene un solo lector, envíala por la conexión de ese lector en vez de hacer que el lector pregunte una y otra vez.

## Lo que el simulador deja fuera

Aquí Redis es un almacén sin persistencia: si muere, las posiciones se pierden hasta la siguiente actualización de cada repartidor, unos segundos después, algo aceptable para estos datos pero no lo sería para los pedidos. Ese fallo no se prueba. Los envíos se modelan como una tasa por conexión; el simulador no lleva cada actualización al gateway concreto de su cliente, algo que en un sistema real necesita un canal pub/sub o saber quién tiene cada conexión. No se simulan las redes móviles que cortan conexiones, el envío de GPS por lotes ni el historial del trayecto.

## Para probar

- Pon los App Servers en 2 instancias y ejecuta la prueba oculta. ¿Qué tarjeta cede primero?
- Cambia Redis por PostgreSQL y añade App Servers hasta que pase la avalancha. Compara el coste con el de la referencia.
- Quita la segunda instancia del gateway de WebSocket. ¿Siguen cabiendo 40 000 conexiones, y cuánto margen queda para los envíos?
