# Base de datos multirregión

## El producto

Llevas la base de datos de pedidos de una tienda online que vende en América, Europa y Asia. Los compradores consultan sus pedidos todo el rato, y de vez en cuando hacen o cambian uno. Los App Servers de la tienda ya funcionan en tres regiones de la nube; tu trabajo es la base de datos que tienen detrás. La regla de la empresa es estricta: cuando un comprador ha visto «pedido confirmado», ese pedido tiene que existir, aunque un momento después se pierda una región entera. Unos segundos de compras fallidas durante una caída son aceptables. Un pedido confirmado que desaparece en silencio no lo es.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 3000 peticiones/s |
| Lecturas | 90 % de las peticiones |
| Latencia p95 | 450 ms o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 2000 $ al mes |
| Pedidos confirmados perdidos | Ninguno |

## El tráfico

Los compradores llegan a la tienda a través de un borde, como DNS y un Load Balancer en cada región, después a un App Server, la Orders API, y después a una base de datos SQL. Hay 5 millones de pedidos, y su popularidad sigue una curva Zipf 0,8: los pedidos recientes se consultan más que los antiguos.

- **Consultar un pedido** (90 %). El App Server lee el pedido en la base de datos.
- **Hacer o cambiar un pedido** (10 %). El App Server escribe el pedido en el primario de la base de datos.

Puedes colocar tarjetas en regiones. Una llamada entre dos regiones tarda 70 ms en cada sentido. Una lectura va a un miembro de la base de datos en la región de quien llama cuando hay uno; una escritura va siempre al primario, esté donde esté.

Por defecto, un primario confirma un commit en el acto y lo envía a sus réplicas, que van unos 50 ms por detrás. La propiedad `sync` de una tarjeta SQL puede hacer que el commit espere a una réplica, o a una mayoría de los miembros, antes de confirmarse. Si el primario muere, una réplica se promueve tras el tiempo de conmutación, y lo que el primario antiguo confirmó pero aún no había enviado se pierde.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Se apaga la región del primario** y **Se apaga la región de una réplica**. Tu diseño tiene que superar las tres.
