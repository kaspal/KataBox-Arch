# Descubrimiento de servicios interno

## El producto

La tienda de tu empresa está hecha de muchos servicios pequeños. Antes de que el checkout y el carrito puedan mostrar un total, piden una cotización al servicio Pricing, y Pricing guarda cada cotización que entrega en la Price DB, para que el checkout pueda respetarla después. Son unas 1000 cotizaciones por segundo en el pico.

Quienes llaman no saben dónde se ejecuta Pricing. Lo buscan en el registro de servicios: una zona DNS interna que responde «Pricing está en esta dirección», y quienes llaman guardan esa respuesta durante el TTL del registro. Pricing funciona en us-east, junto a la Price DB, y una copia en espera aguarda en us-west por si la principal muere. La copia en espera tiene que escribir cada cotización en la Price DB de us-east, así que sus respuestas tardan unos 150 ms en lugar de 30. Úsala solo cuando la instancia principal ya no esté.

De vez en cuando fallan dos cosas. Una instancia muere, y quienes llaman deben dejar de llamarla pronto. Y el propio registro cae durante un rato, por una actualización o un cambio de configuración erróneo, y quienes llaman tienen que seguir encontrando Pricing igualmente.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1000 cotizaciones/s |
| Latencia p95 | 50 ms o menos en un día normal |
| Errores | 0,1 % o menos en un día normal |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1000 $ al mes |

Cuando muere la instancia principal de Pricing, la copia en espera puede responder más despacio: un p95 de hasta 300 ms, y como mucho un 10 % de errores en la prueba de cinco minutos. Eso quiere decir que quienes llaman tienen que pasarse a la copia en espera en bastante menos de un minuto. Mientras el registro está caído durante 20 s, puede fallar como mucho un 10 % de las cotizaciones de la prueba de dos minutos.

## El tráfico

- **Pedir una cotización de precio** (100 %). Quien llama busca Pricing a través de un paso de borde, como el registro, y después llama a un App Server de Pricing, que escribe la cotización en el primario de la Price DB. Hay 200 000 productos.

Puedes colocar tarjetas en regiones. Una llamada entre dos regiones tarda 70 ms en cada sentido. El registro es una tarjeta DNS: su TTL decide cuánto tiempo guardan la respuesta quienes llaman, y su enrutamiento (round robin o failover) decide qué dirección entrega. Con enrutamiento por failover responde con el primer destino que conectaste mientras está sano, y con el siguiente cuando no lo está.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.
- **Cae la instancia principal de Pricing**: en el segundo 20, la primera tarjeta App Server de tu diseño muere para siempre, en una ejecución de 300 s.

Hay una prueba oculta más, de la que solo ves el nombre: **El registro cae durante 20 s**. Tu diseño tiene que superar las tres.
