# Vistas previas de enlaces

## El producto

Llevas el backend de una app de chat para equipos. Cuando alguien publica un enlace, el chat muestra una pequeña tarjeta debajo: el título de la página, una descripción corta y una imagen. Para construir esa tarjeta, tu Unfurl Service descarga la página enlazada y lee sus etiquetas. Los mismos enlaces se publican una y otra vez: una noticia, unas notas de versión, un meme que recorre todos los equipos. Una vista previa de hace una hora sirve. Una vista previa también es opcional: si un sitio no responde, el mensaje se muestra con un enlace sin más. Lo que no sirve es un chat donde los mensajes con enlaces se quedan colgados, o fallan, porque algún sitio web va lento.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1000 peticiones/s |
| Latencia p95 | 1000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 500 $ al mes |

## El tráfico

- **Mostrar la vista previa de un enlace publicado** (100 %). La petición puede pasar por un balanceador de carga y llega a tus App Servers. Estos pueden leer la vista previa de una caché (cache-aside). En un fallo de caché, el App Server descarga el sitio enlazado, y su respuesta llena la caché. Descargar el sitio es opcional: si la llamada falla o el App Server deja de esperarla, el mensaje se muestra sin vista previa, y eso no es un error. Hay 2 millones de enlaces distintos, y unos pocos populares se llevan una gran parte de las publicaciones (una popularidad Zipf de 1,1). Una vista previa ocupa unos 2 KB.

Los sitios enlazados responden en unos 200 ms de mediana, con una cola lenta que llega a 1500 ms en el p99. Un App Server conserva su hueco durante toda la descarga, salvo que abandone la llamada antes.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde con mucho movimiento**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Los sitios enlazados se cuelgan durante 30 s**. Tu diseño tiene que superar las dos.
