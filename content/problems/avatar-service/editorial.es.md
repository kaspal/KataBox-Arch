# Solución comentada

## Adónde va la carga

En el pico llegan 5940 lecturas de avatares por segundo y solo 60 subidas. Las subidas son la parte fácil: cada una es una escritura de 1 MB y un trabajo de redimensionado, y una cola deja que unos pocos Workers los atiendan a su ritmo.

La carga de verdad son las lecturas. Son pequeñas, se repiten sin parar y cada una es la misma respuesta para todo el mundo hasta que el dueño sube una foto nueva. El almacenamiento de objetos puede servirlas, pero en este modelo una tarjeta S3 tiene unos 1000 huecos de petición, y cada lectura ocupa uno unos 50 ms o más. En un día normal, las lecturas por sí solas tienen S3 ocupado en torno al 36 %, así que llega a su tope cerca de 16 500 lecturas por segundo. Es de sobra para un día normal y no basta para una mañana que trae 3,5 veces las lecturas.

## El diseño de referencia

El Client manda las lecturas de avatares a una CDN (CloudFront, con sus valores por defecto) cuyo origen es S3. La mayoría de las lecturas se responden en el borde en pocos milisegundos. Un fallo va a S3, y el borde guarda una copia cuando S3 responde, así que el siguiente que vea ese avatar tiene un acierto. Las subidas van por su propio camino: un Load Balancer (AWS ALB), una Upload API en Go con sus 2 instancias por defecto, el original escrito en S3 y un trabajo publicado en una Queue SQS. Cuatro instancias de Resizers Celery con la concurrencia por defecto de 8 toman los trabajos; su tiempo de servicio está en 150 ms porque recortar y redimensionar una foto de 1 MB es más lento que la tarea por defecto de 100 ms del Worker. Están ocupados en torno al 44 % en un día normal.

El diseño cuesta unos 19 723 $ al mes. Casi todo es la CDN, unos 16 939 $: cada lectura es una petición a la CDN a 1,00 $ por millón en este modelo, y la CDN también cobra los bytes que envía, a 0,085 $ por GB. S3 baja a unos 2154 $: las subidas y las lecturas que la CDN no acierta. El p95 es de unos 61 ms.

¿Por qué 61 ms y no 5? La CDN no puede acertar lo que nadie ha pedido últimamente. Con 10 millones de avatares, una cola larga de ellos se ve solo de vez en cuando, y esas lecturas siguen yendo a S3. S3 está ocupado en torno al 4 % en lugar del 36 %, así que más o menos una lectura de cada nueve todavía le llega, suficiente para que el p95 sea la latencia de S3. No pasa nada: el objetivo es 200 ms, y lo que importa es que S3 ya no carga con los avatares populares.

«La hora punta de la mañana» manda 3,5 veces el tráfico durante 20 segundos, a partir del segundo 20. Una CDN no tiene límite de huecos en este modelo, así que los avatares populares no le cuestan nada más al origen; S3 sube a un 8 % de ocupación, y el p95 se queda cerca de 62 ms sin errores. «Una CDN nueva empieza vacía» ejecuta el día normal con la CDN fría. Cada primera lectura de un avatar falla, S3 está ocupado en torno al 10 % mientras el borde se llena, y el p95 es de unos 98 ms, todavía por debajo del objetivo.

El TTL de la CDN se queda en la hora por defecto. Los avatares nunca cambian en el sitio: una subida nueva se guarda con un nombre de archivo nuevo y la app enlaza a él, así que una copia en caché nunca está desfasada. En estas pruebas de 60 segundos, un TTL más largo no cambia nada que puedas medir.

## Por qué falla el primer intento

Un primer intento habitual conecta el Client directamente a S3 para los avatares, con el mismo camino de subidas. Cuesta solo unos 9786 $ al mes, porque una lectura de S3 cuesta 0,40 $ por millón frente a 1,00 $ de la CDN; los bytes cuestan más o menos lo mismo desde cualquiera de las dos (0,09 $ por GB desde S3, 0,085 $ desde CloudFront). Supera «Un día normal» con un p95 de unos 140 ms, y la prueba de la CDN fría igual, porque no tiene CDN que calentar.

La hora punta lo rompe. Llegan a S3 unas 20 800 lecturas por segundo, más que sus 16 500 o así. Sus huecos se llenan, su cola se llena detrás, y S3 empieza a descartar lecturas: falla en torno al 12,8 % de todas las peticiones de la prueba, y el p95 llega a unos 356 ms. Todas las páginas muestran fotos rotas mientras dura la hora punta.

La lección: un archivo pequeño que se lee en cada página encaja perfecto en el borde. La CDN responde las repeticiones, así que el almacenamiento de objetos solo ve las primeras lecturas y la cola larga, y una avalancha de lectores ya no le llega.

## Lo que el simulador deja fuera

La transferencia de datos se cobra a precios de lista: 0,085 $ por GB enviado desde CloudFront, 0,09 $ por GB leído directamente de S3. Las CDN reales venden los grandes volúmenes de transferencia con descuento, lo que inclina el coste todavía más hacia la referencia. Tampoco se modela la caché del navegador: las apps reales guardan los avatares en el dispositivo, lo que quita muchas lecturas antes de que lleguen siquiera a la CDN.

## Cosas para probar

- Conecta el Client a la CDN y a S3 a la vez, y mira cómo se reparten las lecturas: la mitad se salta el borde, y la hora punta vuelve a hacer daño.
- Ejecuta el diseño ingenuo con el tráfico a 2,5 veces y busca dónde empieza S3 a descartar lecturas.
- Pon la CDN también delante de la Upload API. Las subidas no se pueden cachear, así que pasan al Load Balancer: la CDN puede ser la única puerta de entrada.
