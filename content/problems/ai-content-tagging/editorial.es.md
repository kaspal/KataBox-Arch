# Solución comentada

## Adónde va la carga

Cada subida hace tres llamadas: una escritura en el Almacenamiento de objetos, una llamada al clasificador y una escritura de las etiquetas. Solo el clasificador es lento. En Triton una llamada tarda unos 5 ms en empezar, luego lee unos 600 tokens a unos 5000 tokens por segundo (120 ms) y después escribe su respuesta de un token: unos 130 ms en total. Con 250 subidas por segundo eso mantiene unas 33 fotos en curso, así que la única instancia de GPU y sus 64 Huecos de lote están ocupados más o menos a la mitad en un día normal. Puede terminar como mucho unas 64 ÷ 0,13 ≈ 480 fotos por segundo.

La prueba oculta, «La medianoche de Año Nuevo», triplica el tráfico del segundo 20 al segundo 60: 750 subidas por segundo durante 40 segundos. Son unas 270 por segundo más de las que la GPU puede terminar. Algo tiene que esperar. El diseño decide qué espera: la subida del usuario o las etiquetas.

## El diseño de referencia

Un AWS ALB envía las subidas a 2 Go App Servers. Cada uno escribe la foto en Amazon S3 y publica un mensaje en una Cola RabbitMQ, y la petición del usuario termina. 2 Celery Workers con la Concurrencia por instancia subida de 8 a 64 consumen la cola, llaman a una tarjeta NVIDIA Triton (1 instancia, Tipo de modelo Clasificador, los 64 Huecos de lote por GPU por defecto) y escriben las etiquetas en DynamoDB.

La concurrencia se sube porque un worker conserva su hueco durante los 130 ms de la llamada al clasificador: con los 8 huecos por defecto, 2 Workers tienen 16 huecos, y solo alimentarían la GPU con unas 120 fotos por segundo. Con 128 huecos mantienen llenos los 64 huecos de la GPU siempre que hay atraso. Un hueco de worker pasa la mayor parte del tiempo esperando a la GPU, así que los huecos de más no cambian el precio de los Workers.

Cuesta unos 4845 $ al mes: 3321 $ S3 (las escrituras de 250 fotos por segundo), 734 $ la GPU Triton, 415 $ DynamoDB, 140 $ los App Servers y otros 140 $ los Workers, 70 $ RabbitMQ y 25 $ el ALB. En un día normal la GPU y los Workers están ocupados en torno al 52 % cada uno, el p95 hasta completar es de unos 508 ms y no hay errores.

A medianoche, la cola recibe las fotos de más según llegan. Los App Servers siguen limitándose a escribir en S3 y publicar, así que no falla ninguna subida. La GPU trabaja a tope y va procesando el atraso durante la ráfaga y después: las etiquetas llegan tarde, con un p95 hasta completar de unos 22 s (como mucho unos 23 s en 20 semillas, por debajo del límite de 60 s de la prueba), y no se pierde ninguna foto. La GPU está ocupada en torno al 85 % en toda la ejecución. Se dimensionó para un día normal y nunca tuvo que crecer.

Para el reto de coste, la búsqueda de pruebas no encontró nada por debajo del 92 % del coste de la referencia (4443 $): las escrituras de fotos y la única GPU son la mayor parte de la factura, y el diseño necesita las dos. Este problema no tiene reto de coste.

## Por qué falla el primer intento

El primer intento obvio llama al clasificador desde el App Server, dentro de la subida: el mismo ALB y los 2 Go App Servers, S3, una tarjeta Triton y DynamoDB, sin la cola ni los Workers. Cuesta unos 4635 $. En un día normal parece mejor que la referencia: el p95 es de unos 316 ms, porque nada espera en una cola, y no hay errores.

A medianoche se rompe. La GPU puede terminar unas 480 fotos por segundo y llegan 750, así que las llamadas hacen cola en la GPU. Cada subida que espera conserva su hueco del App Server, así que los 128 huecos de los App Servers también se llenan, y las subidas nuevas se descartan en la puerta: falla en torno al 18,4 % de todas las subidas, y los App Servers descartan unas 9200. El usuario nunca esperaba a la etiqueta, pero la subida falló por su culpa.

Que el diseño en línea aguante cuesta más de lo que parece. Una segunda instancia de Triton (5369 $ en total) sigue fallando en torno al 9,1 % de las subidas, porque el siguiente límite son los huecos de los App Servers; hacen falta 2 instancias de Triton y 4 App Servers (5509 $) para llevar la ráfaga en línea. Es una GPU pagada todo el mes para estar ocupada unos minutos al año.

La idea es esta: el trabajo que el usuario no espera va detrás de una cola. Así una ráfaga se convierte en un retraso del trabajo de fondo en vez de en errores de cara al usuario, y el nivel caro se puede dimensionar para un día normal.

## Lo que el simulador deja fuera

No se simula la precisión del clasificador, ni los píxeles de las fotos: una foto es un tamaño en tokens. No se modelan las miniaturas, la detección de duplicados, el índice de búsqueda que se construye con las etiquetas ni la app mostrando «etiquetas pendientes». El precio de la GPU es una cifra didáctica para un servidor de tipo g5.xlarge, y su tiempo por foto sale del Tiempo hasta el primer token y la Velocidad del prompt de la tarjeta. La cola guarda cada mensaje que acepta; en esta prueba no se alcanzan los límites de memoria o disco de una cola real.

## Para probar

- Quita la cola y los Workers de la referencia y conecta los App Servers a la GPU y a DynamoDB. Ejecuta «La medianoche de Año Nuevo» y mira los descartes de los App Servers.
- Devuelve los Workers a 8 huecos cada uno y ejecuta «Un día normal». ¿Dónde se acumula el atraso?
- Dale al primer intento 2 instancias de Triton y vuelve a ejecutar la prueba oculta. ¿Qué tarjeta es ahora el límite?
