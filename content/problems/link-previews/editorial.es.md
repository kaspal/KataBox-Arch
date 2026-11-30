# Solución comentada

## Adónde van los huecos

En el pico se publican 1000 enlaces por segundo. Un App Server ocupa un hueco por cada descarga hasta que el sitio responde. Los sitios responden en unos 200 ms de mediana, pero la cola lenta sube la media, así que si cada publicación descargara su sitio, habría unos cientos de huecos ocupados en todo momento. Un Go App Server tiene 64 huecos.

Cuando los sitios se cuelgan, cada descarga tarda unos 4 segundos más. Si cada publicación siguiera descargando su sitio, habría unos 4000 huecos ocupados a la vez. Ningún nivel de App Servers dentro de este presupuesto tiene tantos, y cuando los huecos se llenan, cada petición espera en la cola o se descarta, también las que nunca necesitaban un sitio.

Así que importan dos números: cuántas publicaciones llegan a un sitio, y cuánto tiempo puede ocupar un hueco cada una.

## El diseño de referencia

Un AWS ALB envía las publicaciones a 4 Go App Servers con un tiempo límite de llamada de 600 ms. Estos leen las vistas previas en modo cache-aside de una Redis Cache de 2 GB (el valor por defecto) con un TTL de 3600 s. En un fallo de caché, el App Server descarga el sitio, y la respuesta llena la caché. Cuesta unos 329 $ al mes: 280 $ de los App Servers, 25 $ del ALB y 24 $ de Redis.

La caché hace la mayor parte del trabajo. Los enlaces populares se publican una y otra vez, así que la mayoría de las publicaciones se responden desde Redis y nunca salen de tus servidores. 2 GB caben alrededor de un millón de vistas previas de 2 KB, la mitad de los 2 millones de enlaces, y la mitad que no cabe son los enlaces que casi nadie publica. El TTL sube de los 300 s por defecto a 3600 s porque el enunciado dice que una vista previa de hace una hora sirve: un TTL más largo significa menos descargas. Con un TTL de 300 s el diseño también pasa, pero el p95 de una tarde con mucho movimiento sube de unos 149 ms a unos 356 ms, porque fallan más publicaciones en la caché.

El tiempo límite de llamada es lo que protege a los App Servers. Una descarga que tarda más de 600 ms se abandona: el hueco se libera y el mensaje se muestra con un enlace sin más. Eso no es un error, porque la vista previa es opcional. 600 ms queda muy por encima de la mediana de 200 ms de los sitios, así que en un día normal solo se corta la cola más lenta de las descargas.

En "Una tarde con mucho movimiento" el p95 es de unos 148,9 ms sin errores, y los App Servers están ocupados en torno al 10 %. "Los sitios enlazados se cuelgan durante 30 s" añade 4 segundos a cada llamada a un sitio desde el segundo 20, durante 30 segundos. Los fallos de caché terminan ahora todos en el tiempo límite de 600 ms, sin vista previa. El p95 es de unos 328,9 ms, sin errores, y los App Servers están ocupados en torno al 15 %.

Para el reto de coste, un diseño de prueba se queda en el 31 % del coste de la referencia, por debajo del objetivo del 50 %. Mantiene la misma forma, el tiempo límite de llamada y el TTL, con 1 App Server y una caché de 0,5 GB. Con la caché y el tiempo límite en su sitio, a los App Servers les queda muy poco trabajo; los 4 de la referencia dejan margen para una tarde con más movimiento que el pico indicado.

## Por qué falla el primer intento

Un primer intento habitual manda cada publicación directamente al sitio: un AWS ALB y 6 Go App Servers, sin caché y sin tiempo límite de llamada. Cuesta unos 445 $ y pasa "Una tarde con mucho movimiento", pero por poco: el p95 es de unos 834 ms frente al límite de 1000 ms, y los App Servers están ocupados en torno al 76 %, todo ello esperando a los sitios.

"Los sitios enlazados se cuelgan durante 30 s" lo rompe. Cada publicación ocupa ahora un hueco durante más de 4 segundos, los 384 huecos se llenan y las publicaciones nuevas se descartan. Fallan en torno al 44,9 % de las peticiones, y el p95 es de unos 4231 ms. La mayoría de las publicaciones fallidas habrían estado bien sin vista previa; fallaron porque esperaban detrás de un sitio que no respondía.

Cada arreglo por separado no basta:
- Añadir la caché de la referencia pero sin tiempo límite de llamada también falla: en torno al 3,85 % de errores y un p95 de unos 2074 ms durante el cuelgue. La caché reduce las descargas, pero cada una de las que quedan sigue ocupando su hueco más de 4 segundos.
- Un tiempo límite de llamada sin caché solo pasa el cuelgue con unos 14 App Servers, y eso cuesta unos 1005 $, el doble del presupuesto.

La idea es esta: una llamada al servidor de otro ocupa tu capacidad todo el tiempo que él decida tardar. Cachea lo que ya descargaste, para que salgan pocas llamadas, y ponles un plazo a las que salen, para que un sitio lento te cueste una vista previa, no tus servidores.

## Lo que el simulador deja fuera

Aquí todos los sitios enlazados son un solo proveedor, así que "los sitios se cuelgan" ralentiza todos los sitios a la vez; en la vida real es más común un solo sitio lento, y hace el mismo daño cuando su enlace es popular. Los servicios de vistas previas reales también limitan el tamaño de página que descargan, siguen redirecciones y guardan una caché negativa corta para los sitios que fallaron, para no reintentar un sitio caído en cada publicación. También se puede servir una vista previa caducada cuando falla una descarga ("Servir caducado ante error durante" de una caché), pero aquí una vista previa que falta ya es aceptable, así que la prueba no ve la diferencia. Descargar páginas no tiene precio en el simulador.

## Cosas que probar

- Quita el tiempo límite de llamada de la referencia y ejecuta "Los sitios enlazados se cuelgan durante 30 s". Mira lo ocupados que se ponen los App Servers.
- Vuelve a poner el TTL de la caché en 300 s y ejecuta "Una tarde con mucho movimiento". Compara el p95 con el de un TTL de 3600 s.
- Quita la caché y sube los App Servers hasta que pase el cuelgue. Compara el coste con el presupuesto.
