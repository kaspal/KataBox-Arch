# Transcripción de reuniones en tiempo real

## El producto

Tu producto de videollamadas muestra subtítulos en directo y guarda la transcripción de cada reunión. Mientras dura una reunión, su app envía a tu servicio los últimos 5 segundos de audio, y las palabras vuelven como subtítulos. Los subtítulos solo sirven mientras siguen el ritmo de quien habla. Hay reuniones todo el día, cada día laborable, y la mayoría empiezan a la hora en punto: a las 9 de la mañana hay el triple de reuniones en directo que en una hora normal, durante el primer tramo de la mañana.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 80 fragmentos/s (unas 400 reuniones en directo) |
| Latencia p95 (un fragmento, desde que se sube hasta su texto) | 2000 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Presupuesto | 160 000 $ al mes |

## El tráfico

- **Transcribir 5 segundos de una reunión** (100 %). La petición puede pasar por un balanceador de carga, llega a tus Servidores de aplicaciones, y estos llaman a una tarjeta de Inferencia de modelos que convierte el audio en texto. Un fragmento de 5 segundos son unos 250 tokens de audio de entrada (300 en el p95) y unos 15 tokens de texto de salida (30 en el p95).

## Los modelos que puedes usar

- **Una API alojada de voz a texto.** Las tarjetas de API de OpenAI y de API de Gemini transcriben audio. Tu cuenta con cada una permite **8000 peticiones por minuto** y **6 000 000 de tokens por minuto**, para todas tus claves de ese proveedor juntas. Esos son los límites de tu cuenta y no puedes subirlos (el simulador los aplica a cada tarjeta de ese proveedor; el Inspector los muestra, sin poder cambiarlos). Una llamada que pasa un límite se rechaza con un 429. Los tokens se cobran a los precios de la tarjeta.
- **Tus propias GPU.** Una tarjeta de Inferencia de modelos **NVIDIA Triton** ejecuta un modelo de voz abierto. Pon su Tipo de modelo en "Chat (generación de texto)", el modo de la tarjeta para los modelos que escriben su salida token a token, y mantén sus velocidades: el primer token tras 5 ms más la lectura del audio a 5000 tokens por segundo, y después 80 tokens por segundo para un fragmento solo. Triton agrupa en lotes: una GPU trabaja con hasta **Huecos de lote por GPU** fragmentos a la vez (64 en esta tarjeta, lo máximo que el modelo cabe en memoria), y con un lote lleno cada fragmento se escribe a la mitad de velocidad. Un fragmento que encuentra todos los huecos ocupados espera. Las **Instancias** de la tarjeta son sus GPU, y cada una cuesta 734 $ al mes.

Un Servidor de aplicaciones mantiene su hueco durante toda la llamada al modelo. El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una hora normal**: el tráfico de arriba, en el pico.

Hay una prueba oculta más, y solo ves su nombre: **Las 9 de la mañana: el triple de reuniones**. Tu diseño tiene que pasar las dos.
