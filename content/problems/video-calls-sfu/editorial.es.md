# Editorial

## Adónde va la carga

La señalización es pequeña: 100 peticiones por segundo, cada una una escritura corta del estado de una sala. El problema son los medios. 6000 personas en llamadas ocupan cada una un flujo en un servidor de medios mientras dura la llamada, y todas tienen que caber en algún sitio.

Cuánto lleva un servidor depende de lo que hace con el vídeo. Una MCU decodifica el vídeo de cada participante y codifica una imagen nueva, que es un trabajo pesado: una instancia de Wowza lleva 8 flujos por 250 $ al mes. Llevar 6000 así exige 750 instancias, unos 187 500 $ al mes. Una SFU solo reenvía paquetes: una instancia de LiveKit lleva 500 por 70 $. Llevar 6000 exige 12 instancias, 840 $ al mes. El retraso difiere tanto como el coste: unos 0,2 s de cámara a pantalla a través de una SFU, unos 7 s a través de un servidor que transcodifica.

La segunda pregunta es dónde están los servidores. Los participantes se reparten entre todos los servidores de medios a los que llegan. Cuando una región se apaga, todos los que estaban en sus servidores se reconectan a los de la otra región, así que cada región tiene que poder llevar a las 6000 personas sola.

## El diseño de referencia

El diseño tiene dos regiones, us-east y eu-west, construidas igual. En cada una, un AWS ALB al que se llega por una arista `ws` envía la señalización a 2 Go App Servers, que escriben el estado de la sala en una tarjeta Amazon DynamoDB. La tarjeta DynamoDB de us-east es la primaria, unida por una arista Replicate a la de eu-west. Los clientes se conectan directamente a un LiveKit Media Server en modo SFU en cada región, con 15 instancias cada uno.

Cuesta unos 2596 $ al mes: 2100 $ las dos tarjetas LiveKit, 280 $ los App Servers de señalización, 166 $ DynamoDB y 50 $ los dos ALB.

En "Una tarde de trabajo normal" los participantes se reparten entre las dos regiones, unos 3000 en los 7500 flujos de cada tarjeta. La p95 es de unos 200 ms, el retraso de reenvío de la SFU, sin errores, y todos los participantes están conectados.

"Una tarjeta de servidor de medios se reinicia durante un despliegue" mata la tarjeta LiveKit de us-east durante 30 s. Sus participantes se reconectan a eu-west, que tiene hueco para todos; al menos el 99,9 % de los participantes sigue conectado en cada segundo, y no falla nada.

"Se apaga la región de la base de datos de llamadas" pierde us-east desde el segundo 30 hasta el final. Sus participantes se reconectan a eu-west, de nuevo con al menos el 99,9 % conectado en cada segundo. La señalización falla durante unos segundos, hasta que las comprobaciones de salud dejan de enviarla a la región apagada y DynamoDB promueve la réplica de eu-west: falla en torno al 3,5 % de las peticiones, por debajo del 10 % que permite la prueba. "Se apaga la otra región" pierde eu-west. La primaria sigue funcionando, así que solo falla la señalización enviada a eu-west antes de que las comprobaciones de salud lo detecten: en torno al 0,68 % de las peticiones.

Props cambiadas respecto a sus valores por defecto:
- **Instancias de LiveKit 15** en cada región (por defecto 2). Cualquiera de las dos regiones tiene que llevar a los 6000 participantes: 12 instancias es lo mínimo que cabe, sin hueco para una ráfaga de gente que entra o una reconexión lenta. 15 llevan 7500, así que una región que toma el relevo queda llena al 80 %.
- **El modo SFU** es el valor por defecto de LiveKit; es la elección de la que trata el problema.

Para el reto de coste, un diseño de prueba cuesta unos 2036 $, el 78 % de la referencia: 12 instancias de LiveKit y 1 App Server de señalización en cada región. Pasa porque las pruebas nunca ponen más de 6000 participantes en una región, y la reconexión es instantánea en el simulador; sin ningún margen, unos pocos participantes más durante un relevo serían rechazados.

## Por qué falla el primer intento

Un primer intento habitual mezcla cada llamada en un servidor, como hace una MCU: un AWS ALB y 2 Go App Servers de señalización sobre una tarjeta DynamoDB, y los clientes conectados a un Wowza Media Server en modo transcode con 10 instancias. Son 2500 $ de servidores de medios de un total de 2831 $, cerca del presupuesto, y lleva 80 flujos.

En "Una tarde de trabajo normal" solo 80 de los 6000 participantes consiguen un flujo. Los demás son rechazados, lo reintentan cada segundo y vuelven a ser rechazados: falla en torno al 98,3 % de las peticiones. Los 80 conectados se ven unos 6,9 s tarde en el p95: tres segmentos de 2 s más 1 s de transcodificación. Las dos pruebas ocultas fallan igual, con en torno a un 99,6 % de errores. La solución no son más instancias de Wowza: llevar a todos exigiría 750, más de 50 veces el presupuesto.

Conviene conocer dos medias soluciones:
- LiveKit en modo transcode con segmentos de 0,5 s, en un solo sitio, lleva a todos y aquí sale barato, pero el retraso es de unos 2,5 s en el p95. La prueba normal falla por latencia.
- LiveKit en modo SFU con 15 instancias, sin regiones, supera las pruebas visibles pero lo pierde todo con su región: en torno a un 99,5 % de errores cuando se apaga la región de la base de datos. Dos regiones con 8 instancias cada una superan la tarde normal pero no pueden llevar a todos en una región: en torno a un 93,7 % de errores en esa misma prueba.

La idea es esta: para llamadas en grupo pequeñas, reenvía los flujos; no los mezcles. Una SFU lleva unas sesenta veces más participantes por instancia que un servidor que transcodifica, con una quinta parte de segundo de retraso en vez de segundos. Después dimensiónala para el día en que se pierde una región: cada región tiene que llevar todas las llamadas.

## Lo que el simulador deja fuera

Aquí un participante es un flujo. Una SFU real reenvía el vídeo de cada participante a todos los demás de la llamada, así que su trabajo crece con el cuadrado del tamaño de la llamada, y usa simulcast para enviar a cada espectador una calidad que le cabe; una MCU real envía a cada participante un flujo mezclado. Los caminos de red no se simulan: los servidores de medios de la otra región llevan a un participante igual que el cercano, sin retraso extra, y los clientes reales eligen el servidor más cercano. WebRTC va sobre UDP, a través de servidores TURN cuando un cortafuegos lo exige; nada de eso se modela, ni tampoco el ancho de banda (el ajuste Bandwidth de la tarjeta es una nota). Reconectarse es instantáneo en cuanto un servidor tiene hueco; los clientes reales tardan un segundo o dos en renegociar.

## Cosas que probar

- Baja cada tarjeta LiveKit a 8 instancias y ejecuta "Una tarjeta de servidor de medios se reinicia durante un despliegue".
- Cambia los servidores de medios de la referencia al modo transcode y ejecuta la prueba normal. Compara la p95.
- Quita el servidor de medios de la región eu-west y mira el coste que necesitaría el de us-east para llevar a todos con margen.
