# Caché de prompts

## El producto

Llevas un sitio de alquileres vacacionales. Los anfitriones escriben sus anuncios en su idioma, y cuando un huésped abre un anuncio en otro idioma, tu servicio de traducción le pide a un modelo de lenguaje alojado, la API de Claude, que lo traduzca. El prompt siempre se construye igual: las mismas instrucciones fijas, el texto del anuncio y el idioma del huésped. Así que todos los huéspedes que abren el mismo anuncio en el mismo idioma envían al modelo el mismo prompt, palabra por palabra, y reciben la misma respuesta. Los anfitriones editan sus anuncios de vez en cuando, y un huésped tiene que ver el texto nuevo antes de una hora.

Cada llamada al modelo cuesta tokens, y tu cuenta tiene límites por minuto. Tu trabajo es dejar de pagar, y de esperar, por respuestas que el modelo ya ha dado.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 25 peticiones/s |
| Latencia p95 | 5000 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Presupuesto | 270 000 $ al mes |

## El tráfico

- **Traducir un anuncio** (95 %). La petición puede pasar por una tarjeta de borde, llega a tus Servidores de aplicaciones, puede leer una caché (cache-aside) y, si falla la caché, el Servidor de aplicaciones llama al modelo y guarda la respuesta en la caché. Hay alrededor de 1 000 000 de pares de anuncio e idioma, y algunos se abren mucho más que otros (una popularidad Zipf de 0,7).
- **Traducir un anuncio destacado** (5 %). La misma ruta, para los 50 anuncios de la portada, en 8 idiomas: 400 prompts distintos, todos más o menos igual de populares.

Un prompt tiene unos 1200 tokens (2200 en el p95: las instrucciones y el anuncio) y la traducción unos 120 tokens (220 en el p95). Una traducción ocupa unos 2 KB en una caché. Tu tarjeta de Inferencia de modelos es la API de Claude con sus velocidades por defecto. Tu cuenta permite 3000 peticiones por minuto y 3 000 000 de tokens por minuto; no puedes subir esos límites (el simulador los aplica a cada tarjeta de API de Claude, y el Inspector los muestra, sin poder cambiarlos). El huésped espera la traducción, así que el Modo de API se queda en Tiempo real. Una llamada que pasa un límite se rechaza con un 429 y cuenta como petición fallida. El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay una prueba oculta más, y solo ves su nombre: **Una campaña de vacaciones pone 50 anuncios en la portada**. Tu diseño tiene que pasar las dos.
