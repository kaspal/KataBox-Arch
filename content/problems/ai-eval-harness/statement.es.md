# Banco de evaluación a escala

## El producto

Llevas el banco de evaluación de un equipo que publica un asistente construido sobre un modelo de lenguaje alojado. Cada cambio de prompt, cada cambio de herramientas y cada actualización del modelo se puntúa contra un conjunto de casos de prueba, y las puntuaciones van a un almacén de datos, donde unos paneles comparan una ejecución con la siguiente.

Hay dos tipos de evaluación:
- **Pruebas de humo.** Cada pull request ejecuta unas pocas decenas de casos rápidos en la CI. Un ingeniero está esperando el resultado, y el trabajo de la CI le da a cada caso hasta 30 segundos.
- **La batería nocturna.** Cada noche, un trabajo programado ejecuta la batería completa, unos 200 000 casos, contra la versión actual. El equipo lee el informe por la mañana; nadie espera ningún caso concreto. Los ingenieros de otras zonas horarias siguen abriendo pull requests mientras se ejecuta.

Los dos tipos de evaluación usan la misma cuenta de la empresa en la API de Claude, que permite 4000 peticiones y 2 000 000 de tokens por minuto en tiempo real.

**Tiempo a escala.** La batería nocturna real dura horas. El simulador ejecuta minutos, así que el problema está a escala: los casos de la batería llegan durante dos minutos, y "listo para el informe de la mañana" se convierte en un p95 de 30 segundos desde que se encola hasta que se puntúa. Los límites por minuto y el tráfico de la CI mantienen su tamaño real.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Pruebas de humo | 4 casos/s |
| Batería nocturna | 60 casos/s mientras se ejecuta |
| p95 (humo: la respuesta; batería: desde que se encola hasta que se puntúa) | 30 000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Casos de la batería perdidos o en la Cola de mensajes fallidos | ninguno |
| Presupuesto | 135 000 $ al mes |

El p95 se toma sobre los dos tipos juntos. El coste mensual se juzga en la prueba visible, la misma regla que en todos los demás problemas.

## El tráfico

- **Un caso de prueba de humo de la CI** (4 por segundo). El ejecutor de la CI (la tarjeta Cliente) llama a un Servidor de aplicaciones, que envía el caso a una tarjeta de Inferencia de modelos, escribe la puntuación en el almacén y responde. Un caso de humo son unos 600 tokens de entrada (1500 en el p95) y 150 de salida (400 en el p95). La respuesta puede tardar varios segundos, así que pon el Tiempo límite del Cliente en 30 000 ms.
- **Un caso de la batería de evaluación nocturna** (60 por segundo mientras se ejecuta la batería). Un Planificador publica cada caso en una Cola. Un Worker lo toma, lo envía a una tarjeta de Inferencia de modelos y escribe la puntuación en el almacén. Un caso de la batería son unos 1200 tokens de entrada (3000 en el p95) y 250 de salida (700 en el p95). Está marcado como trabajo que puede esperar, así que la API por lotes puede atenderlo; un caso de humo no lo está, y una llamada en modo por lotes para él falla.

El "Límite de peticiones por minuto" y el "Límite de tokens por minuto" de la tarjeta de Inferencia de modelos son los límites de tu cuenta, 4000 y 2 000 000: el simulador los aplica a cada tarjeta de API de Claude (el Inspector los muestra, sin poder cambiarlos). Una llamada que los supera se rechaza con un HTTP 429. Un Worker ocupa su hueco durante la llamada al modelo y la escritura en el almacén. Una escritura en el almacén ocupa uno de sus huecos unos 300 ms.

Cuando la llamada de un Worker falla, la Cola vuelve a intentar el caso tras una espera, hasta sus "Reintentos máximos". Un caso que falla en todos los reintentos va a una Cola de mensajes fallidos si hay una conectada a la Cola; si no, se pierde. En los dos casos nunca se puntuó, así que el juez lo cuenta: no se permite ninguno.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una evaluación corta durante la jornada**: pruebas de humo de la CI y una ejecución pequeña de la batería (6 casos por segundo), durante dos minutos.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **La batería nocturna completa** y **La batería nocturna completa en una noche lenta del proveedor**. Tu diseño tiene que superar las tres.
