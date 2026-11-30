# Despliegue canario de un modelo nuevo

## El producto

Tienes la función de «respuestas sugeridas» de una app de correo: cuando alguien abre un correo, aparecen debajo tres respuestas cortas, escritas por un modelo de lenguaje que ajustas y alojas tú. El modelo corre en vLLM, en tus propias GPU, detrás de un pequeño servicio de modelo que monta el prompt, llama al modelo y comprueba que la respuesta son tres respuestas bien formadas. Cada semana el equipo de ML entrena una versión nueva, y llega a producción desplegando una versión nueva de ese servicio. La versión nueva pasó sus pruebas offline, pero las pruebas offline se dejan cosas, y un modelo puede fallar de maneras en que no falla un cambio de código.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 60 peticiones/s |
| Latencia p95 | 2000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Presupuesto | 2200 $ al mes |

## El tráfico

Hay un solo tipo de petición.

- **Sugerir respuestas a un correo** (100 %). La petición puede pasar por un balanceador de carga y llega al servicio de modelo, que tiene que ser una tarjeta de Microservicio. El servicio llama a una tarjeta de Inferencia de modelos con el Tipo de modelo en Chat. El prompt es el correo y su hilo: unos 400 tokens de media, 900 en el p95. La respuesta tiene unos 30 tokens, 60 en el p95. Quien llama conserva su hueco durante toda la llamada.

Ejecuta el modelo en vLLM. Una instancia de vLLM cuesta 734 $ al mes; trabaja con hasta 16 peticiones a la vez por defecto (sus Huecos de lote por GPU), y cada petición decodifica más despacio cuantas más comparten la GPU.

Una versión nueva del modelo sale como un despliegue del Microservicio. La tarjeta tiene tres ajustes de despliegue: **Despliegue por etapa** (la parte de sus instancias que recibe la versión nueva en cada etapa), **Tiempo de observación** (cuánto dura cada etapa antes de la siguiente; 0 lleva la versión a todas a la vez) y **Reversión automática** (los health checks revierten una etapa cuando la detectan). Sin reversión automática, una versión mala se queda hasta que alguien la revierte a mano.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El modelo nuevo rompe su formato de salida** y **El modelo nuevo es mucho más lento**. Tu diseño tiene que superar las tres.
