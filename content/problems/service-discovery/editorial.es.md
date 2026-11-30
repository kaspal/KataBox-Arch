# Solución comentada

## Adónde va la carga

La carga es pequeña: 1000 cotizaciones por segundo. Un Go App Server tarda unos 5 ms en una cotización y la Price DB unos 5 ms en la escritura, así que una cotización servida en us-east tarda unos 15 ms y ocupa un hueco del App Server durante ese tiempo. De media hay unos 15 huecos ocupados, y dos instancias tienen 128.

La copia en espera es distinta. Su escritura en la Price DB cruza de us-west a us-east y vuelve, 70 ms en cada sentido, así que allí una cotización tarda unos 150 ms. A 1000 cotizaciones por segundo eso mantiene ocupados unos 150 huecos, diez veces más que en us-east. La copia en espera tiene que dimensionarse para eso, y el tráfico normal tiene que quedarse lejos de ella: si la mitad de las cotizaciones fueran a us-west, el p95 sería la mitad lenta.

Lo difícil es el TTL del registro. Quien llama guarda la respuesta del registro durante el TTL y la usa sin volver a preguntar. Ese número decide los dos fallos:
- **El registro cae.** Quien tiene una respuesta todavía dentro de su TTL sigue funcionando. Quien ve caducar la suya no puede buscar Pricing, y falla. Con respuestas de todas las edades, la parte de quienes llaman que ha perdido su respuesta crece del 0 al 100 % a lo largo de un TTL.
- **Muere una instancia.** Los health checks lo notan en pocos segundos, y el registro empieza a responder con la copia en espera. Pero quienes ya tienen guardada la respuesta antigua siguen llamando a la instancia muerta hasta que caduca, así que la parte que todavía va allí baja del 100 % al 0 a lo largo de un TTL.

Un TTL más largo ayuda en el primer caso y perjudica en el segundo. La respuesta es un TTL entre los dos.

## El diseño de referencia

Quienes llaman (una tarjeta Client) buscan Pricing en una tarjeta DNS Route 53, el registro de servicios, con Routing en Failover y un TTL de 30 s. Está conectada primero a «Pricing, main», 2 instancias de Go App Server en us-east, y después a «Pricing, standby», 4 instancias de Go en us-west. Las dos escriben en la Price DB, una tarjeta PostgreSQL en us-east.

Cuesta unos 691 $ al mes: 280 $ la copia en espera, 260 $ la Price DB, 140 $ las instancias principales y 11 $ el registro. En «Un día normal» todas las cotizaciones van a us-east: el p95 es de unos 28,8 ms, sin errores, y las instancias principales están ocupadas un 11 %. La copia en espera no hace nada.

«Cae la instancia principal de Pricing» mata la tarjeta principal en el segundo 20, para siempre, en una ejecución de 300 s. Durante los segundos siguientes, hasta que los health checks coinciden en que está caída, falla cada cotización. Después el registro responde con la copia en espera, y quienes aún tienen la respuesta antigua se van pasando a medida que caduca, todos en menos de 30 s. La ejecución termina con un 5,6 % de errores, por debajo del límite del 10 %, y un p95 de unos 168 ms. La copia en espera está ocupada un 49 % llevándolo todo.

«El registro cae durante 20 s» detiene el registro del segundo 20 al 40. Las respuestas caducan a un ritmo constante, así que al final de la caída más o menos dos tercios de quienes llaman han perdido la suya; cuando el registro vuelve, todos resuelven de nuevo. La ejecución termina con un 5,5 % de errores, por debajo del límite del 10 %.

Dos propiedades cambian respecto a su valor por defecto:
- **TTL del registro de 30 s** (por defecto, 300 s). Tiene que ser más largo que la caída que debe aguantar, y lo bastante corto para sacar a quienes llaman de una instancia muerta en bastante menos de un minuto. Al ajustarlo, la ventana que superaba las dos pruebas era estrecha: 15 s fallaba la caída del registro (un 10,4 % de errores), 20 s la superaba (8,3 %), 55 s todavía superaba la prueba de la instancia (9,8 %) y 60 s la fallaba (10,6 %). Con 30 s las dos pruebas quedan un poco por encima de la mitad de su límite.
- **Routing del registro en Failover** (por defecto, Round robin). Round robin reparte las cotizaciones entre las dos tarjetas de Pricing. Entonces la mitad paga el viaje entre regiones, y «Un día normal» falla con un p95 de unos 164 ms. Failover manda todo a la instancia principal mientras está sana.

La copia en espera tiene 4 instancias (por defecto, 2) porque cada una de sus cotizaciones ocupa un hueco unos 150 ms. Con 3 también pasa, ocupada un 66 %; 4 dejan margen para un día con más tráfico.

## Por qué falla el primer intento

El primer intento obvio sabe que una instancia muerta debe salir de la rotación rápido, así que pone el TTL del registro en 5 s. Todo lo demás es igual que en la referencia, por los mismos 691 $. Supera las dos pruebas visibles: los mismos 28,8 ms en un día normal, y solo un 1,5 % de errores cuando muere la instancia principal, porque quienes llaman se pasan en segundos.

Entonces el registro cae durante 20 s. A los 5 s ha caducado cada respuesta guardada, y durante los 15 s restantes nadie puede encontrar Pricing. La ejecución termina con un 14,7 % de errores, muy por encima del 10 % que permite la prueba. Las instancias estuvieron sanas todo el tiempo; quienes llamaban simplemente no podían encontrarlas.

El error contrario es dejar el TTL en su valor por defecto de 300 s. Aguanta la caída del registro sin problema (un 0,5 % de errores), pero cuando muere la instancia principal, la mayoría de quienes llaman la siguen llamando durante minutos: falla un 50 % de las cotizaciones de la ejecución de cinco minutos.

La idea es esta: un TTL de DNS es un compromiso, no un ajuste de velocidad. Es cuánto tiempo pueden vivir quienes llaman sin el registro, y también cuánto tiempo siguen llamando a algo que ya no está. Elígelo pensando en las dos cosas: más largo que las caídas del registro que esperas, más corto que el tiempo que puedes permitirte mandar tráfico a una instancia muerta.

## Lo que el simulador deja fuera

El simulador trata las respuestas guardadas por quienes llaman como si tuvieran edades repartidas por igual, así que las partes de arriba crecen y bajan en línea recta; los clientes y resolvers reales son más irregulares, y algunos ignoran el TTL por completo. Los sistemas de descubrimiento reales suelen evitar el compromiso de otras formas: quienes llaman se quedan con la última respuesta conocida cuando el registro no responde (stale-if-error), los registros envían los cambios a quienes llaman en lugar de esperar a un TTL, y un balanceador o un service mesh reintentan una llamada fallida en otra instancia. Aquí el DNS en round robin se entera de un destino muerto por los health checks al momento, sin esperar al TTL; uno real no. La vuelta a la instancia principal cuando se recupera no se prueba.

## Para probar

- Pon el TTL en 15 s y ejecuta la prueba oculta, y después en 60 s y ejecuta «Cae la instancia principal de Pricing». Mira cómo la línea de errores en Results baja en línea recta después del cambio.
- Pon Routing en Round robin y ejecuta «Un día normal». Compara el p95 con la latencia de la instancia principal.
- Baja la copia en espera a 2 instancias y ejecuta «Cae la instancia principal de Pricing». Cada una de sus cotizaciones ocupa un hueco diez veces más que en us-east; mira su cola.
