# Monitor de disponibilidad

## El producto

Llevas un servicio de monitorización de disponibilidad. Los clientes te dan la dirección de su sitio web y tú lo compruebas una vez por minuto: le envías una petición y registras si respondió y con qué rapidez. Cuando un sitio deja de responder, el cliente recibe una alerta. Cada minuto se comprueban 60 000 sitios.

Una comprobación es diminuta: una petición al servidor de otro y una línea en una base de datos de resultados. Pero los sitios que compruebas son justo los que se rompen. En un día normal casi todos responden en una fracción de segundo. En un mal día se apaga una empresa de hosting entera, y sus sitios no rechazan la conexión: simplemente nunca responden.

Un sitio que no ha respondido en 2 segundos cuenta como caído para esa comprobación. Esperar más no le dice nada nuevo al cliente. Lo que no puede pasar es que un hosting caído retrase las comprobaciones de todos los demás clientes: una alerta que llega diez minutos tarde es el producto fallando.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1000 comprobaciones/s |
| Tiempo de comprobación p95 | 5000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 1100 $ al mes |
| Comprobaciones perdidas | Ninguna |

El tiempo de comprobación se mide desde el momento en que toca la comprobación hasta que su resultado queda guardado.

## El tráfico

- **Comprobar el sitio de un cliente** (95 %). Un Scheduler (el reloj de comprobaciones) publica cada comprobación pendiente en un broker. Un Worker la toma, dedica unos 5 ms a preparar la petición, llama al sitio y escribe el resultado en una Time-Series Database. La llamada al sitio es opcional: si falla, o el Worker deja de esperarla, la comprobación se registra como «caído», y eso no es un error.
- **Comprobar un sitio del hosting compartido** (5 %). La misma comprobación, para los sitios de clientes que usan todos una misma gran empresa de hosting.

Los sitios responden en unos 150 ms de mediana, con una cola lenta que llega a 1200 ms en el p99. Los sitios del hosting compartido responden igual, hasta que el hosting tiene un problema. Un Worker mantiene su hueco durante toda la llamada, salvo que la abandone antes.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un minuto normal**: el tráfico de arriba, en el pico.
- **El hosting compartido rechaza las conexiones**: durante 30 segundos, el hosting compartido rechaza todas las conexiones, así que cada llamada a él falla tras más o menos un segundo.

Hay una prueba más oculta, de la que solo ves el nombre: **El hosting compartido deja de responder**. Tu diseño tiene que superar las tres.
