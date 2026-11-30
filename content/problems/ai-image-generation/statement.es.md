# Cola de generación de imágenes

## El producto

Tu app convierte un prompt escrito en una imagen. Ejecuta su propio modelo de imágenes en dos GPU que alquila por meses. Hay dos planes. Los usuarios de pago miran una barra de progreso hasta que aparece su imagen, y pagan para que aparezca rápido. Los usuarios gratuitos envían un prompt y encuentran la imagen más tarde en su galería; en una tarde con mucho trabajo eso puede tardar minutos, y lo aceptan. Las imágenes gratis son la mayor parte del tráfico, y llegan en oleadas: cuando se difunde una publicación sobre la app, llegan en masa altas gratuitas.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 8 imágenes/s |
| Latencia p95 (imágenes de pago, desde el envío hasta que la imagen está lista) | 20 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 2500 $ al mes |

## El tráfico

- **Generar una imagen (plan de pago)** (50 %). La petición puede pasar por una tarjeta de borde, llega a tus Servidores de aplicaciones, y estos publican un trabajo en una Cola. Un Worker toma el trabajo y llama a una tarjeta de Inferencia de modelos. Se mide desde el envío hasta que la imagen está lista.
- **Generar una imagen (plan gratuito)** (50 %). La misma ruta. Un trabajo gratuito está marcado como trabajo masivo, y se mide solo por la respuesta al envío: nadie lo mira, así que el límite del p95 lo deciden las imágenes de pago.

## Tus GPU

El modelo de imágenes escribe una imagen como unos 400 tokens de imagen (480 en el p95), uno tras otro, después de leer un prompt de unos 80 tokens. Usa una tarjeta de Inferencia de modelos **NVIDIA Triton** y pon su Tipo de modelo en "Chat (generación de texto)", el modo de la tarjeta para los modelos que escriben su salida token a token. Mantén las velocidades de la tarjeta: una imagen sola se escribe a 80 tokens por segundo, unos 5 s.

Triton agrupa en lotes: una GPU trabaja con hasta **Huecos de lote por GPU** imágenes a la vez (64 en esta tarjeta, lo máximo que tu modelo cabe en memoria), y cada imagen del lote frena a las demás. Con un lote lleno, cada imagen se escribe a la mitad de velocidad. Un trabajo que encuentra todos los huecos ocupados espera. Las **Instancias** de la tarjeta son sus GPU, y cada una cuesta 734 $ al mes.

Un Worker mantiene su hueco durante toda la llamada al modelo. Una Cola reparte los trabajos por orden de llegada, salvo que esté activado su ajuste "Primero lo urgente (prioridad)": entonces reparte todos los trabajos no marcados como masivos antes que cualquier trabajo masivo.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico de arriba, en el pico.

Hay dos pruebas ocultas más, y solo ves sus nombres: **Una avalancha del plan gratuito: cinco veces las imágenes gratis** y **Una promoción del plan de pago: el doble de imágenes de pago**. Tu diseño tiene que pasar las tres.
