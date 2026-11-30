# Solución comentada

## Adónde va la carga

En el pico llegan 2000 peticiones por segundo, y el 99,5 % pide una imagen que se dibujó una vez y no va a cambiar nunca. Si cada vista llega a un App Server, cada una ocupa un hueco durante los 30 ms de la generación más la lectura del almacenamiento de objetos, unos 50 ms de mediana. Es trabajo real, hecho una y otra vez para una respuesta que siempre es la misma.

Las vistas están sesgadas: un código popular lo cargan miles de personas. Una campaña lo empeora mucho. Un correo con un código llega a unos cuantos millones de buzones, y durante un rato una sola imagen es la mayor parte de tu tráfico.

Así que la pregunta no es lo rápido que puedes generar. Es lo poco que necesitas hacerlo.

## El diseño de referencia

Los clientes se conectan solo a una CDN CloudFront, con un TTL de 604 800 s (7 días, el máximo que permite). Un código no cambia nunca, así que no hay motivo para dejar que una copia caduque antes. Detrás de la CDN, un AWS ALB manda los fallos de caché y los códigos nuevos a 2 Go App Servers con un tiempo de servicio de 30 ms, que leen y escriben los códigos en S3.

En un día normal cuesta unos 5885 $ al mes: 5252 $ la CDN, 468 $ S3, 140 $ los App Servers y 25 $ el ALB. Los App Servers están ocupados alrededor de un 25 %. El p95 es de unos 117 ms: la mayoría de las vistas se responden en el borde en unos pocos milisegundos, pero los códigos que nadie ha cargado en un tiempo siguen fallando en la caché y pagan la generación y la lectura.

«Sale un correo de campaña» manda 10 veces el tráfico entre los segundos 20 y 40, y la popularidad se afila hasta un Zipf de 1,4, así que un solo código se lleva la mayoría de las vistas. Esas vistas aciertan en la CDN: los App Servers bajan a un 9 % de ocupación, y el p95 cae a unos 7,2 ms, sin errores.

La CDN es la mayor parte de la factura, porque cobra por cada petición que responde. Ese es el intercambio: pagas por vista en el borde para no pagar nunca por una multitud en el origen. Para el reto de coste, la búsqueda no encontró nada por debajo del 80 % del coste de la referencia: el mejor diseño que demostró se quedó en el 98 %.

## Por qué falla el primer intento

Un primer intento habitual es un AWS ALB delante de 4 Go App Servers con un tiempo de servicio de 30 ms, y S3. Se genera cada vista. Cuesta unos 2525 $ al mes, casi todo por las lecturas de S3, y supera «Un día normal» con los App Servers ocupados alrededor de un 75 % y un p95 de unos 185 ms.

La campaña lo rompe. A 20 000 peticiones por segundo, cada vista sigue ocupando un hueco para generar y leer, y 4 App Servers tienen 256 huecos. Se llenan en cuanto empieza la campaña, las colas se desbordan y falla un 71,8 % de las peticiones, con un p95 de unos 921 ms. Da igual que casi todas las peticiones pidan la misma imagen: los App Servers la vuelven a dibujar cada vez.

La idea: cuando algo se hace una vez y se lee muchas, guarda el resultado terminado, lo más cerca posible de quien lo lee. Así el número de lectores deja de importarle a la parte que lo fabrica.

## Lo que el simulador deja fuera

Una CDN real tiene muchas ubicaciones de borde, y cada una se llena por su cuenta; aquí la CDN es una sola caché compartida con espacio ilimitado. No se cobran el ancho de banda ni el tamaño de la imagen. Un servicio real a menudo generaría el PNG una sola vez al crearlo y lo guardaría, de modo que el origen solo copiaría un archivo. El límite de 7 días del TTL es de la tarjeta; las CDN reales permiten más.

## Para probar

- Conecta los clientes a la CDN y también al ALB, y ejecuta la campaña. La mitad de las vistas se saltan ahora el borde.
- Baja el TTL de la CDN a 60 s y compara la carga de los App Servers y el p95 en un día normal.
- En el primer intento, sube los App Servers hasta que la campaña pase, y compara la factura con la de la referencia.
