# Servicio de traducción

## El producto

Llevas un mercado en línea que vende en doce idiomas. Los vendedores escriben sus anuncios en su propio idioma, y un modelo de lenguaje alojado, la API de Claude, los traduce para los compradores. Hay dos tipos de trabajo. Los textos cortos (el título de un anuncio, un botón, el nombre de una categoría) se traducen cuando una página los necesita, mientras el comprador espera. La descripción completa de un anuncio nuevo se traduce cuando el vendedor lo publica; puede aparecer en los otros idiomas unas horas después. Los mismos textos cortos se muestran a muchos compradores, y un título traducido hoy al español sigue siendo el título correcto en español la semana que viene.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 20 peticiones/s |
| Latencia p95 | 4000 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Descripciones perdidas | ninguna |
| Presupuesto | 80 000 $ al mes |

## El tráfico

- **Mostrar un título o un botón en el idioma del comprador** (97 %). La petición puede pasar por una tarjeta de borde, llega a tus Servidores de aplicaciones, puede leer una caché (cache-aside) y, si falla la caché, el Servidor de aplicaciones llama al modelo y guarda la respuesta en la caché. Hay unos 500 000 textos distintos (cada texto en cada idioma), y unos pocos se muestran mucho más que el resto (una popularidad Zipf de 1,1). Un texto envía unos 150 tokens al modelo (300 en el p95: el texto, las instrucciones y el glosario de la tienda) y recibe unos 30 (60 en el p95). Una traducción ocupa 1 KB más o menos.
- **Traducir la descripción de un anuncio nuevo** (3 %). El Servidor de aplicaciones la publica en una Cola, y un Worker la toma y llama a una tarjeta de Inferencia de modelos. Una descripción envía unos 1500 tokens (3000 en el p95) y recibe más o menos los mismos. Se mide desde que se publica hasta que está traducida. Cuando una llamada falla, la Cola lo vuelve a intentar unas cuantas veces y después se rinde: la descripción se pierde.

Tu cuenta de la API de Claude permite 10 000 peticiones y 450 000 tokens por minuto en tiempo real. Esos límites son el nivel de tu cuenta y no puedes subirlos (el simulador los aplica a cada tarjeta de API de Claude; el Inspector los muestra, sin poder cambiarlos). Una llamada que pasa un límite se rechaza con un 429. El "Modo de API" de una tarjeta puede ser "Lotes (más barato, más lento)": la mitad del precio por token y sin límites por minuto, pero las respuestas vuelven horas después, así que solo sirve para el trabajo que nadie está esperando. El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay dos pruebas ocultas más, y solo ves sus nombres: **Una gran rebaja: cuatro veces el tráfico durante 2 minutos** y **Un gran vendedor importa un catálogo: ocho veces los anuncios nuevos**. La prueba de la importación mide las descripciones hasta que están traducidas, así que permite un p95 de 60 s. Tu diseño tiene que pasar las tres.
