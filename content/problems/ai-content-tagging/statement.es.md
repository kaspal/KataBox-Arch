# Etiquetado de contenido

## El producto

Tienes una app para compartir fotos. Cuando alguien sube una foto, un clasificador de imágenes la mira y le añade etiquetas como «playa», «perro» o «tarta de cumpleaños», para que luego la gente pueda buscar en su biblioteca y la app pueda agrupar las fotos en álbumes. Alojas tú el clasificador en NVIDIA Triton, hoy en un solo servidor de GPU. Nadie espera a las etiquetas: la subida termina cuando la foto está guardada a salvo, y no pasa nada si las etiquetas aparecen un poco después. Pero una subida fallida es un recuerdo perdido, y al final cada foto tiene que quedar etiquetada.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 250 subidas/s |
| Latencia p95 hasta completar | 5 s o menos (foto guardada y etiquetada) |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Mensajes perdidos | Ninguno |
| Presupuesto | 6500 $ al mes |

## El tráfico

Hay un solo tipo de petición.

- **Subir una foto** (100 %). La subida puede pasar por un balanceador de carga y llega a tus App Servers. El App Server guarda la foto en el Almacenamiento de objetos. Después la foto va a una tarjeta de Inferencia de modelos con el Tipo de modelo en Clasificador, y las etiquetas que devuelve se escriben en un Almacén NoSQL. El App Server puede hacer él mismo esas dos llamadas, o publicar la foto en un broker para que un Worker las haga.

La latencia se mide hasta completar: desde que llega la subida hasta que sus etiquetas están guardadas. Para el clasificador, una foto son de media unos 600 tokens de fragmentos de imagen (hasta unos 1000), y la respuesta es un conjunto de etiquetas. En Triton una foto tarda unos 130 ms, y cada instancia de GPU trabaja con hasta 64 fotos a la vez (sus Huecos de lote por GPU). Quien llama conserva su hueco durante toda la llamada.

El paso del modelo es obligatorio: cada foto tiene que quedar etiquetada.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **La medianoche de Año Nuevo**. Tu diseño tiene que superar las dos.
