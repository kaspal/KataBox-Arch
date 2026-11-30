# Cuotas de uso y facturación

## El producto

Tu empresa vende un asistente de escritura como API. Veinte clientes empresariales lo llaman desde sus propias aplicaciones, cada uno con su propia clave de API. Por detrás, cada llamada va a una única cuenta de la empresa en la API de Claude, que permite 4000 peticiones y 1 000 000 de tokens por minuto. Cuando la cuenta lo supera, el proveedor rechaza las llamadas con un HTTP 429, sea cual sea el cliente que gastó los tokens.

El plan de cada cliente incluye hasta 60 000 tokens por minuto, y a final de mes cada cliente paga los tokens que usó. Las facturas salen de un almacén de facturación: cada llamada respondida debe dejar allí un registro de uso (cliente, tokens de prompt, tokens de respuesta). Un registro que nunca llega es una llamada que le pagaste al proveedor y que no puedes facturar.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 10 peticiones/s |
| Tiempo hasta el primer token p95 | 2500 ms o menos |
| p95 desde la llamada hasta el uso registrado (la respuesta y luego la escritura en el almacén) | 15 000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Registros de uso perdidos | ninguno |
| Presupuesto | 130 000 $ al mes |

## El tráfico

- **Una llamada a la API de un cliente** (95 %). Diecinueve clientes, cada uno con su propia clave de API, se reparten este tráfico a partes iguales.
- **Llamadas del cliente cuyo agente se desboca** (5 %). El vigésimo cliente, con una clave de API. En un día normal envía lo mismo que cualquier otro cliente.

Una llamada típica envía unos 700 tokens de prompt (1800 en el p95) y recibe unos 150 tokens (400 en el p95). Cada llamada pasa por la API Gateway (y por cualquier Limitador de tasa que pongas en el camino), y luego un Servidor de aplicaciones llama a la tarjeta de Inferencia de modelos, responde al cliente y publica el registro de uso de la llamada en un broker. Un Worker toma el registro del broker y lo escribe en el almacén. El tiempo medido va desde la llamada hasta que su registro de uso queda escrito. Una respuesta larga tarda varios segundos, así que las aplicaciones de los clientes (la tarjeta Cliente) la esperan hasta 30 s: pon el Tiempo límite del Cliente en 30 000 ms. Una respuesta larga tarda varios segundos, así que las aplicaciones de los clientes (la tarjeta Cliente) la esperan hasta 30 s: pon el Tiempo límite del Cliente en 30 000 ms.

El "Límite de peticiones por minuto" y el "Límite de tokens por minuto" de la tarjeta de Inferencia de modelos son los límites de tu cuenta, 4000 y 1 000 000: el simulador los aplica a cada tarjeta de API de Claude (el Inspector los muestra, sin poder cambiarlos).

Un Limitador de tasa guarda un token bucket por cada clave de API. Su Cuenta dice qué cuenta el bucket: Peticiones, o Tokens (prompt + respuesta). Con Tokens, cada llamada saca del bucket sus tokens de prompt y de respuesta, el Límite son tokens por segundo por clave, y la Ráfaga, cuántos tokens puede gastar una clave de golpe. Una llamada que rechaza recibe un 429 ("por encima de la cuota de tu plan"). Para los diecinueve clientes normales es un error; para el cliente cuyo agente se desboca, un rechazo es lo que dice su plan que debe pasar, así que cuenta como un éxito.

Cuando un broker no puede entregar un registro, una Cola lo reintenta hasta su "Reintentos máximos" y luego lo descarta (o lo pasa a una Cola de mensajes fallidos, donde tampoco nadie lo factura); un Stream guarda el registro en su log y lo vuelve a intentar hasta que sale bien.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El agente de un cliente llama a la API en bucle** y **El almacén de facturación no responde durante 30 s**. Tu diseño tiene que superar las tres.
