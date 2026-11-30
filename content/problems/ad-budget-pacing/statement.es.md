# Ritmo de gasto de anuncios

## El producto

Llevas los servidores de anuncios de una plataforma de publicidad. Los anunciantes ponen un presupuesto diario a cada campaña, y esperan que se gaste de forma pareja a lo largo del día: que no se acabe a las 10 de la mañana, y que nunca se pase de lo acordado. Las ad exchanges mandan peticiones a tus servidores de anuncios todo el día. Antes de pujar por una campaña, un servidor de anuncios mira cuánto le queda de presupuesto. Cuando gana y el anuncio se muestra, el precio de la impresión se tiene que descontar de ese presupuesto.

Hay 20 000 campañas activas, y unas pocas grandes se llevan la mayor parte del tráfico. Cuando lanza una gran marca, una sola campaña puede llevarse casi la mitad.

El presupuesto puede ir un poco por detrás del gasto: uno o dos segundos de retraso son unos céntimos de gasto de más. Un minuto de retraso es dinero de verdad. Algunas impresiones se muestran dentro de apps móviles, y los móviles las notifican tarde, a veces con muchos segundos de retraso. Esas también tienen que descontarse del presupuesto.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 20 000 peticiones/s |
| Latencia p95 | 50 ms o menos |
| Latencia p99 | 5 s o menos |
| Gasto tardío | 1 % o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 1100 $ al mes |
| Mensajes perdidos | Ninguno |

Las consultas de presupuesto son el 96 % de las peticiones, así que el p95 es en la práctica lo rápido que se responde una consulta. Los registros de gasto se miden hasta que el gasto está descontado del presupuesto restante; son el 4 % más lento, así que el p99 es en la práctica cuánto va el presupuesto por detrás. El gasto tardío es la parte de los registros de gasto en ventanas que llegan cuando su ventana ya está cerrada del todo, y se quedan fuera del presupuesto.

## El tráfico

Las ad exchanges llegan a tus servidores de anuncios, App Servers, a través de un balanceador de carga.

- **Mirar el presupuesto de una campaña antes de pujar** (96 %). El servidor de anuncios lee el presupuesto restante de la campaña, de una caché o de una base de datos.
- **Apuntar el precio de una impresión ganada** (3,6 %). El servidor de anuncios descuenta el precio del presupuesto en la base de datos él mismo, o publica el gasto en un broker para un Stream Processor, que suma el gasto por campaña y escribe el presupuesto restante en el almacén que leen las consultas. El momento en que ocurrió cada impresión suele ser 200 ms antes de que te llegue, y hasta 1,5 s en el p99.
- **Apuntar una impresión en app notificada tarde** (0,4 %). Lo mismo, pero el móvil la notifica tarde: unos 3 s después de ocurrir de mediana, y 20 s en el p99.

La popularidad de las campañas sigue una curva Zipf de 1,0 en una hora normal. En SQL, la fila de una campaña vive siempre en el mismo shard.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una hora normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Una gran marca lanza en horario de máxima audiencia** y **Los móviles recuperan la conexión**. Tu diseño tiene que superar las tres.
