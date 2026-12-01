# Pies de foto por lotes

## El producto

Llevas un mercado de fotos de stock. Los fotógrafos suben cerca de un millón de fotos nuevas al día, y cada foto necesita un pie de foto corto: lo usa el índice de búsqueda, y también el texto alternativo que leen los lectores de pantalla. Un modelo de visión escribe los pies de foto. Una foto sale a la venta en cuanto se sube; su pie de foto puede llegar en cualquier momento antes de que se construya el índice de búsqueda del día siguiente, así que ninguna persona espera ninguna llamada concreta.

La empresa ha fijado un presupuesto mensual para los pies de foto, y el modelo es casi todo.

**Tiempo a escala.** Un pie de foto real puede llegar con un día de retraso. El simulador ejecuta minutos, así que "antes del índice de mañana" se convierte en "en menos de 60 segundos desde que se encola". El tráfico y los tamaños en tokens son los reales.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Fotos a las que poner pie | 12 fotos/s |
| Plazo (p95, desde que se encola hasta que se guarda el pie de foto) | 60 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Fotos perdidas | ninguna |
| Fotos en la Cola de mensajes fallidos | ninguna |
| Presupuesto | 80 000 $ al mes |

El coste mensual es lo que costaría el ritmo de la ejecución si siguiera durante un mes entero, la misma regla que en todos los demás problemas. Los precios de los tokens son los precios didácticos del registro.

## El tráfico

- **Poner pie de foto a una foto nueva** (100 %). Un Planificador publica cada foto nueva en una Cola. Un Worker la toma de la Cola, lee la foto del Almacenamiento de objetos, la envía a una tarjeta de Inferencia de modelos (un modelo de chat que lee imágenes) y escribe el pie de foto en un Almacén NoSQL. El tiempo medido va desde que la foto se encola hasta que su pie de foto queda guardado.

Una foto se reduce antes de enviarla, así que siempre cuesta unos 1600 tokens de prompt (1700 en el p95, con las instrucciones). Un pie de foto son unos 60 tokens (120 en el p95). La cuenta con el proveedor del modelo permite 10 000 peticiones y 4 000 000 de tokens por minuto (el "Límite de peticiones por minuto" y el "Límite de tokens por minuto" de la tarjeta): el simulador los aplica a cada tarjeta de API de Claude (el Inspector los muestra, sin poder cambiarlos). Un Worker ocupa su hueco durante toda la llamada al modelo.

Cuando una llamada falla, la Cola vuelve a intentar la foto tras una espera, hasta sus "Reintentos máximos". Una foto que falla en todos los reintentos va a una Cola de mensajes fallidos si hay una conectada a la Cola; si no, se pierde. Una foto en la Cola de mensajes fallidos nunca recibió su pie de foto, así que el juez la cuenta: no se permite ninguna.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Las subidas de un día normal**: 12 fotos por segundo durante dos minutos.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El doble de subidas después de un festivo** y **El proveedor del modelo cae durante 30 s**. Tu diseño tiene que superar las tres.
