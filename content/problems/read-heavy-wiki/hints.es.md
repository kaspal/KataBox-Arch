## 1
Casi todas las peticiones son lecturas, y la mayoría de los lectores reciben exactamente la misma página. ¿Cuántas de esas lecturas tienen que llegar a tu base de datos, o siquiera a tus App Servers?

## 2
Las páginas anónimas son idénticas para todos, así que una caché en el borde puede responderlas antes de que te lleguen. Los lectores con sesión iniciada no pueden usar una página compartida, pero sí pueden compartir el texto del artículo: guárdalo en una caché en memoria delante de la base de datos. Cuando un editor guarda, escribe también el texto nuevo en esa caché, para que nadie lea de ella la copia antigua. Las réplicas de lectura también repartirían las lecturas, pero una réplica va un poco por detrás de la primaria.

## 3
Conecta los lectores solo a una CDN CloudFront, luego un AWS ALB, 2 App Servers Node.js, una Redis Cache y PostgreSQL. Los App Servers leen a través de la caché (cache-aside) y escriben cada edición en la base de datos y luego en la caché. Pon el TTL de la CDN en 5 s, el límite del enunciado, y activa «Agrupar fallos (protección de estampida)»; los valores por defecto bastan en las demás tarjetas.
