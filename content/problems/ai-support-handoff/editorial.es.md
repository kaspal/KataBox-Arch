# Editorial

## Adónde va la carga

Nueve de cada diez mensajes son chat normal: el Servidor de aplicaciones llama al modelo y devuelve la respuesta, en unos 2 o 3 segundos. El modelo es la factura: unas 10 llamadas por segundo de unos 660 tokens.

El décimo mensaje es el paso a una persona. Tiene dos partes con dueños muy distintos. El resumen sale de tu modelo, y el cliente ve su resultado. El ticket va al sistema de otro, el helpdesk, y el cliente no necesita ver nada de él salvo que existirá. Ese es todo el problema: si la respuesta al cliente espera al helpdesk, cada tropiezo del helpdesk se convierte en un fallo de tu chat.

Las pruebas ocultas son esos tropiezos. "La API del helpdesk tarda 20 s por llamada durante un minuto" añade 20 s a cada llamada al helpdesk del segundo 20 al segundo 80 de una prueba de 150 s. "El helpdesk cae durante 45 s" hace fallar todas las llamadas del segundo 20 al 65. Ninguna de las dos toca el modelo.

## El diseño de referencia

El Cliente web envía los mensajes a Servidores de aplicaciones Go (2 instancias), que llaman a una tarjeta de Inferencia de modelos API de Claude con sus valores por defecto. Para un paso a una persona, el Servidor de aplicaciones escribe el resumen con el modelo, publica el ticket en una Cola Amazon SQS con Reintentos máximos 10 y responde al cliente. Un Worker Celery con sus valores por defecto (2 instancias, 8 tareas a la vez cada una) consume la Cola y llama al helpdesk, dibujado como una tarjeta de API de terceros con Proveedor "helpdesk".

Cuesta unos 53 624 $ al mes: 53 341 $ por los tokens del modelo, 140 $ por los Servidores de aplicaciones, 140 $ por los Workers y 3 $ por la Cola. En un día normal el p95 es de unos 2,6 s, fijado por el modelo, sin errores y sin tickets perdidos.

Cuando el helpdesk pasa a tardar 20 s por llamada, el cliente no lo nota: la respuesta se envió cuando el ticket llegó a la Cola. Los Workers sí lo notan. Llega un paso a una persona más o menos cada segundo y ahora ocupa un hueco de Worker durante 20 s, así que durante ese minuto los pasos a una persona necesitan unos 20 huecos y los Workers tienen 16: están llenos, y los tickets esperan en la Cola. En toda la prueba los Workers están ocupados alrededor del 39 % en lugar del 3 %. Los tickets se abren tarde, pero se abren todos. La prueba termina con un p95 de unos 2,7 s, un 0,07 % de errores (alguna respuesta del chat pasa de los 5 s del cliente, como cualquier día) y ningún ticket perdido.

Cuando el helpdesk está caído, todas las llamadas de los Workers fallan y la Cola vuelve a entregar el ticket más tarde, esperando cada vez más entre intentos. **Reintentos máximos 10** es la única propiedad cambiada respecto a su valor por defecto, y la decide la caída. Con los 3 por defecto, un ticket que llega al principio de la caída de 45 s gasta sus intentos antes de que vuelva el helpdesk: se pierden 27 tickets. Con 5 se pierden 10; con 6, ninguno. 10 deja margen para una caída algo más larga que esta. La prueba termina sin errores y sin tickets perdidos.

El reto de coste no encontró ningún diseño al 80 % de este coste o menos: los tokens del modelo son más del 99 % de la factura.

## Por qué falla el primer intento

Un primer intento habitual hace que el propio Servidor de aplicaciones llame al helpdesk, justo después del resumen, y responda al cliente cuando vuelve el número de ticket. Cuesta unos 53 481 $ y pasa "Un día normal": el helpdesk responde en unos 250 ms, así que el paso a una persona es solo un poco más lento que un mensaje de chat.

Cuando el helpdesk pasa a tardar 20 s, cada paso a una persona de ese minuto lo espera, y el cliente se rinde a los 5 s. Falla más o menos una petición por segundo durante un minuto, y la prueba termina con alrededor del 2,9 % de errores, por encima del límite del 1 %. Peor que el número: el cliente vio un error después de pedir una persona, y el trabajo del Servidor de aplicaciones se perdió.

Cuando el helpdesk está caído, cada paso a una persona de esos 45 s falla en el acto: alrededor del 3,1 % de errores. Nada los reintenta, porque la petición que los reintentaría es un mensaje de chat de un cliente que ya ha fallado.

La idea es esta: cuando un paso llama a un sistema que no gestionas y el usuario no necesita su respuesta, no hagas esperar al usuario. Ponlo en una cola, responde enseguida y deja que un worker haga la llamada con reintentos dimensionados para las caídas que ese sistema tiene de verdad.

## Compromisos

- **El cliente no recibe número de ticket.** Con la Cola, la respuesta solo puede prometer que una persona contestará. Si los clientes necesitan el número, genera tu propia referencia antes de publicar y adjúntala al ticket del helpdesk cuando se cree.
- **Workers frente a una API lenta.** Más Workers no hacen más rápido un helpdesk lento; solo dejan que más llamadas esperen a la vez. Aquí los 16 huecos se quedan un poco atrás durante el minuto lento y se ponen al día después, lo que está bien para un ticket que puede tardar minutos. Si los pasos a una persona crecieran, las 15 llamadas por segundo que acepta el helpdesk pasarían a ser el límite, y una Cola es también lo que te permite quedarte por debajo.
- **Una Cola de mensajes fallidos (DLQ)** guardaría los tickets que agotan sus reintentos en lugar de perderlos. La prueba no la necesita con 10 reintentos, y de todos modos limita a cero los tickets enviados a la DLQ: un ticket en una DLQ sigue siendo un cliente al que nadie ha llamado.

## Lo que el simulador deja fuera

El simulador no comprueba que un ticket se abra una sola vez. Un Worker real que agota su tiempo después de que el helpdesk creara el ticket lo crearía otra vez en el reintento; envía una clave de idempotencia (tu propia referencia) con cada llamada de creación. La calidad del resumen, la propia cola de los agentes y el correo al cliente no se simulan. La lentitud y la caída del helpdesk las declaran las pruebas; un helpdesk real también puede devolver errores en unas llamadas y no en otras. Los precios son los precios didácticos del registro para un modelo alojado de la clase Sonnet; la suscripción del helpdesk no se factura.

## Para probar

- Quita la Cola y conecta el Servidor de aplicaciones directamente al helpdesk, y ejecuta la prueba del helpdesk lento. Mira qué peticiones fallan.
- Vuelve a poner los Reintentos máximos de la Cola en 3 y ejecuta la prueba de la caída. Cuenta los tickets perdidos.
- Deja los Workers en 1 instancia con una Concurrencia por instancia de 4, y ejecuta la prueba del helpdesk lento. Mira cuánto tardan ahora en abrirse los tickets.
