# Solución comentada

## Adónde va la carga

Una imagen son unos 400 tokens. Con B de los 64 huecos de una GPU ocupados, cada imagen se escribe a 80 × (1 − 0,5 × B ÷ 64) tokens por segundo, así que una GPU llena escribe 64 × 40 = 2560 tokens por segundo: 6,4 imágenes por segundo, de unos 10 s cada una. Dos GPU hacen como mucho unas 12,8 imágenes por segundo.

Una tarde normal son 8 imágenes por segundo, unos 3200 tokens por segundo: las dos GPU están ocupadas un 37 % más o menos, y nada espera. La avalancha del plan gratuito son 4 imágenes de pago y 20 gratis por segundo, 24 en total, casi el doble de lo que pueden hacer las GPU. Llegan unos 11 trabajos por segundo más de los que salen, así que crece una cola durante toda la prueba. Nada puede hacerla desaparecer salvo comprar GPU: tiene que esperar en algún sitio. El diseño decide quién espera.

## El diseño de referencia

El Cliente web envía los prompts a una tarjeta de Servidor de aplicaciones Go (2 instancias), que publica cada trabajo en una Cola RabbitMQ con "Primero lo urgente (prioridad)" activado. Workers Celery (2 instancias, Concurrencia por instancia 64) toman los trabajos y llaman a una tarjeta NVIDIA Triton con 2 Instancias (2 GPU), Huecos de lote por GPU en 64 y Tipo de modelo "Chat (generación de texto)". Cuesta unos 1818 $ al mes: 1468 $ de las 2 GPU, 140 $ de los Servidores de aplicaciones, 140 $ de los Workers y 70 $ de la Cola.

En una tarde normal las GPU están ocupadas un 37 % más o menos y el p95 de pago es de unos 7,4 s. En la avalancha, las GPU van llenas (ocupadas un 97 % más o menos) y la cola de trabajos gratuitos crece en la Cola. Cada trabajo de pago se reparte antes que cualquier trabajo gratuito, así que solo espera a que se libere el siguiente hueco, una fracción de segundo, y después tarda unos 10 s en un lote lleno. El p95 de pago es de unos 10,7 s, el 54 % del límite. En la promoción, 8 imágenes de pago y 4 gratis por segundo mantienen las GPU casi llenas, y el p95 de pago es de unos 9,5 s.

Por qué cambia cada ajuste:
- **"Primero lo urgente (prioridad)" en la Cola.** Es la lección: los trabajos de pago van por delante de todos los gratuitos, por larga que sea la cola gratuita.
- **Concurrencia por instancia 64 en los Workers.** Un Worker mantiene su hueco durante toda la llamada al modelo, así que los Workers deciden cuántos trabajos hay en las GPU. 2 × 64 = 128 huecos de Worker coinciden con 2 × 64 = 128 huecos de GPU: las GPU siguen llenas, y cada trabajo de más espera en la Cola, donde se aplica la prioridad.
- **Tipo de modelo "Chat (generación de texto)" en la tarjeta Triton.** El modo por defecto de la tarjeta, Clasificador, escribe un token por petición; el modelo de imágenes escribe 400.

Otros tamaños cambian una cosa por otra:
- **Menos huecos de Worker que huecos de GPU** mantiene los lotes más ligeros y cada imagen más rápida. Con 32 por instancia (64 trabajos en las GPU), el p95 de pago en la avalancha baja a unos 7,4 s, pero las GPU hacen como mucho unas 9,6 imágenes por segundo en lugar de 12,8, así que la cola gratuita se vacía más despacio. Con los 8 por instancia por defecto (16 trabajos en las GPU), las GPU hacen unas 3 imágenes por segundo y falla hasta una tarde normal, con un p95 de pago de unos 23,7 s.
- **Más huecos de Worker que huecos de GPU** rompe la prioridad. Con 128 por instancia, 128 trabajos de más esperan en la propia tarjeta de GPU, por orden de llegada, y la mayoría son gratuitos. El p95 de pago en la avalancha es de unos 20,6 s, por encima del límite.
- **Una sola GPU** pasa la tarde normal y la avalancha (los usuarios gratuitos esperan más), pero falla la promoción: 8 imágenes de pago por segundo son más de 6,4, y el p95 de pago es de unos 34,5 s. La promoción está para que un diseño no pueda pasar dejando a los usuarios gratuitos esperando para siempre.

El reto de coste no encontró un diseño por debajo del 80 % del coste de la referencia que pase (el mejor costaba el 90 %): dos GPU son casi toda la factura, y una no basta.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño con la Cola por defecto: los trabajos por orden de llegada. Cuesta los mismos 1818 $ y pasa "Una tarde normal" con el mismo p95 de unos 7,4 s, porque en una tarde normal nada espera. También pasa la promoción (unos 9,5 s): 12 imágenes por segundo todavía caben.

En la avalancha, cada trabajo de pago se pone al final de la misma fila que los gratuitos. La fila crece unos 11 trabajos por segundo, así que un trabajo de pago que llega al cabo de un minuto espera detrás de varios cientos de trabajos gratuitos. El p95 de pago es de unos 56,6 s, casi el triple del límite. Añadir GPU no lo arregla dentro del presupuesto: con 3 GPU (unos 2622 $ al mes, por encima del presupuesto) la fila sigue creciendo y el p95 de pago es de unos 31,9 s; 4 GPU pasan la avalancha (unos 9,2 s) por unos 3426 $ al mes.

La idea es esta: cuando la demanda supera lo que pueden hacer las GPU, alguien espera, y tú eliges quién. Una cola con prioridad delante de las GPU deja que los usuarios que pagan se salten la fila, y solo funciona si la fila está en la cola: da a los Workers tantos huecos como tienen las GPU, no más.

## Lo que el simulador deja fuera

La calidad de la imagen y los detalles de un modelo de difusión no se simulan: una imagen es un número fijo de tokens de salida, escritos a la velocidad de la tarjeta y frenados por un lote lleno en línea recta (una decisión de modelado). Los trabajos gratuitos se miden por la respuesta al envío, así que el juez no ve cuánto espera un usuario gratuito; la prueba de la promoción impide que las GPU sean demasiado pocas. Una cola con prioridad real puede dejar sin servicio para siempre el trabajo masivo bajo una avalancha de pago; aquí eso solo se vería como una cola. La memoria de la GPU no se simula: el límite de 64 imágenes por GPU viene del enunciado. Los precios son las cifras didácticas del registro.

## Para probar

- Desactiva la prioridad de la Cola en la referencia y ejecuta la avalancha. Mira cómo sube el p95 de pago a medida que crece la fila.
- Pon la Concurrencia por instancia de los Workers en 128 con la prioridad activada. ¿Dónde esperan los trabajos de más?
- Ponla en 32 y compara el p95 de pago en la avalancha con el de la referencia. ¿Qué has cedido a cambio?
