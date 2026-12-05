# Solución comentada

## Adónde va la carga

En un día tranquilo la página recibe unas 400 peticiones por segundo: 396 visitas y 4 informes de monitores. Es poco. Lo difícil es el momento: la página solo importa mientras el producto está roto, y justo entonces el tráfico se multiplica por 20, hasta unas 8000 peticiones por segundo.

Así que dos cosas deciden el diseño. Primero, la página no debe depender de nada de lo que depende el producto, o caerá con él. Segundo, la avalancha de visitas no debe llegar a ningún servidor. Solo hay 200 páginas, y unas pocas se llevan la mayoría de las visitas, así que una caché en el borde responde casi todas las peticiones. Con un TTL de 30 s, el origen ve como mucho 200 / 30 ≈ 7 fallos de caché por segundo, la mire quien la mire.

## El diseño de referencia

El Client habla solo con una CDN CloudFront con un TTL de 30 s. Detrás, un balanceador NGINX manda los fallos de caché y los informes de los monitores a un Go App Server, el servicio de estado. Lee las páginas de S3 Object Storage y escribe allí los resultados de los monitores. Nada del diseño se comparte con el producto: ni PostgreSQL, ni los App Servers del producto.

Cuesta unos 1304 $ al mes: 1149 $ la CDN, 60 $ S3, 70 $ el App Server y 25 $ el balanceador. Un día tranquilo tiene un p95 de unos 7,9 ms.

«Se corre la voz de una lentitud» multiplica el tráfico por 20 durante 30 segundos. La CDN lo absorbe: el p95 queda en unos 7,1 ms, no hay errores y el App Server está ocupado como mucho un 5 %.

«Cae la base de datos del producto» mata todas las bases de datos SQL en el segundo 20, para siempre, y multiplica el tráfico por 20 desde ese mismo momento. La página de estado no tiene base de datos SQL, así que para ella no cambia nada: ningún error, un p95 de unos 7,1 ms, y el App Server ocupado un 6 %. Los monitores siguen informando, así que la página muestra la caída a medida que ocurre.

Dos propiedades cambian respecto a su valor por defecto:
- **TTL de la CDN de 30 s** (por defecto, 3600 s). Durante un incidente, una página de hace una hora no sirve de nada. 30 s mantienen la página casi en directo y aun así responden casi todas las visitas en el borde.
- **1 instancia del App Server** (por defecto, 2). El servicio de estado recibe unas 11 peticiones por segundo (fallos de caché e informes); una instancia está ocupada más o menos un 1 %.

## Por qué falla el primer intento

El primer intento obvio añade la página de estado al producto: el Client pasa por el balanceador del producto hasta sus dos Go App Servers, que leen el estado de la PostgreSQL del producto y escriben allí los resultados de los monitores. Cuesta unos 425 $ al mes y supera las dos pruebas visibles: un p95 de unos 29,4 ms en un día tranquilo y de unos 28,8 ms durante el pico, con los App Servers ocupados un 45 %.

Entonces muere la base de datos del producto, y la página de estado muere con ella: falla un 97,5 % de las peticiones. Cada visita y cada informe necesitan PostgreSQL. La página se apaga justo cuando la gente la necesita, y ni siquiera puede registrar que el producto está caído.

Una CDN delante del mismo diseño no lo salva. Sigue fallando la prueba oculta, con un 1,0 % de errores: las visitas que tiene en caché sobreviven, pero cada fallo de caché y cada informe de un monitor siguen yendo a la base de datos muerta.

La idea es esta: una página de estado es un sistema aparte, en una infraestructura aparte. Si comparte una base de datos, un servidor o un despliegue con el producto, comparte también sus caídas.

## Lo que el simulador deja fuera

Una página de estado real suele estar alojada por otra empresa, o al menos en otra cuenta y otra región de la nube, para sobrevivir a un mal día del proveedor del producto; aquí el único fallo es la base de datos del producto. No se simulan las notas que publica el equipo durante un incidente, las suscripciones por correo o SMS, ni la invalidación de la CDN cuando cambia el estado. El TTL de la CDN decide la frescura. El simulador cuenta como desactualizada una visita servida desde una copia anterior al último informe de los monitores, pero este problema no puntúa las visitas desactualizadas.

## Para probar

- Conecta el Client a la CDN y al balanceador a la vez, y mira cuánto del pico llega al App Server.
- Pon el TTL de la CDN en 3600 s. El coste apenas se mueve; piensa en lo que ve un visitante una hora después de empezar un incidente.
- Quita la CDN y pon una Redis Cache en el servicio de estado. ¿Cuántos App Servers necesita el pico, y cuánto cuesta eso?
