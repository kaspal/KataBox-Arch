# Solución comentada

## Adónde va la carga

Un texto corto son unos 150 + 30 = 180 tokens; una descripción, unos 1500 + 1500 = 3000. En el pico de 20 peticiones por segundo, 19,4 son textos y 0,6 son descripciones. Si todo va directo al modelo, son unos 3500 tokens por segundo de textos y 1800 de descripciones: unos 318 000 tokens por minuto, el 71 % de los 450 000 que permite tu cuenta. Un día normal cabe. Una rebaja con cuatro veces el tráfico son unos 1,27 millones de tokens por minuto, casi el triple del límite, y una importación de catálogo con ocho veces las descripciones añade unos 860 000 tokens por minuto solo de descripciones.

Los dos tipos de trabajo necesitan dos arreglos distintos. Los textos se repiten palabra por palabra: el mismo título se muestra a miles de compradores en el mismo idioma, y su traducción nunca cambia. Una caché delante del modelo responde una repetición sin llamarlo. Las descripciones no se repiten, pero nadie las espera, y la API por lotes no tiene límite por minuto.

## El diseño de referencia

El Cliente web envía las peticiones a una tarjeta de Servidor de aplicaciones Go (2 instancias). Para un texto, el Servidor de aplicaciones lee una Caché Redis con 2 GB de memoria y un TTL de 86 400 s (un día) y, si falla, llama a una tarjeta de API de Claude en Tiempo real y guarda la respuesta en la caché. 500 000 traducciones de 1 KB caben en 2 GB. Para una descripción, el Servidor de aplicaciones publica en una Cola Amazon SQS; Workers Celery (2 instancias, Concurrencia por instancia 64) la toman y llaman a una segunda tarjeta de API de Claude con el "Modo de API" en "Lotes (más barato, más lento)".

Cuesta unos 26 934 $ al mes: unos 19 866 $ de tokens de la tarjeta por lotes, 6761 $ de la de tiempo real, 140 $ de los Servidores de aplicaciones, 140 $ de los Workers, 24 $ del Redis y 2 $ de la Cola. Comparar la factura de la tarjeta en tiempo real con la de un diseño que envía todos los textos al modelo (31 945 $ de tokens de textos) da la parte que responde la caché: unos cuatro textos de cada cinco. En un día normal el p95 es de unos 1736 ms, marcado por los textos que fallan en la caché, sin errores.

En la rebaja llegan unas cuatro veces más textos, y sigue llegando al modelo solo uno de cada cinco más o menos: unos 175 000 tokens por minuto, el 39 % del límite. El p95 es de unos 1635 ms, sin errores. En la importación van 4,8 descripciones por segundo a la tarjeta por lotes, que no tiene límite por minuto. Cada una tarda unos 17 s, así que hay unas 80 en curso a la vez, y los Workers están ocupados un 63 % más o menos. El p95 es de unos 21,5 s (aquí las descripciones son una quinta parte de las peticiones, así que lo marcan ellas), sin errores y sin nada perdido.

Por qué cambia cada ajuste:
- **TTL de 86 400 s.** Una traducción no caduca, así que no hay motivo para tirarla tras los 300 s por defecto. Con el TTL por defecto, un texto tiene que volver a pedirse en 5 minutos para acertar, y la caché responde solo unos tres textos de cada cinco: el diseño sigue pasando, pero cuesta unos 32 216 $ al mes.
- **"Modo de API" en Lotes en la segunda tarjeta.** La mitad del precio por token y sin límite por minuto, para el trabajo que puede esperar horas. Una llamada por lotes para un texto fallaría: hay un comprador esperándolo.
- **Concurrencia por instancia 64.** Un Worker mantiene su hueco durante toda la llamada, unos 17 s para una descripción, así que los 8 huecos por instancia por defecto harían cola en la importación. 64 está dentro de lo que se pueden subir gratis los huecos de un worker.

El reto de coste no encontró un diseño más barato que pase (el mejor costaba el 99 % de la referencia): casi toda la factura son tokens, la caché ya responde lo que se repite y las descripciones ya van a precio de lotes.

## Por qué falla el primer intento

Un primer intento habitual lo envía todo a una sola tarjeta de API de Claude en tiempo real: el Servidor de aplicaciones la llama para cada texto, y los Workers para cada descripción. Cuesta unos 71 547 $ al mes y pasa "Un día normal" con un p95 de unos 1879 ms: 318 000 tokens por minuto caben por debajo de 450 000.

La rebaja lo rompe. Con unos 1,27 millones de tokens por minuto, el cubo de tokens (lo de un minuto) se vacía dentro del primer minuto de la rebaja, y desde entonces la mayoría de las llamadas reciben un 429. Falla alrededor del 30,1 % de las peticiones, y se pierden unas 196 descripciones tras sus reintentos. La importación también lo rompe: las descripciones solas pasan el límite, las llamadas de los Workers reciben 429 y se pierden unas 353 descripciones.

Cada arreglo por separado no basta:
- **La caché sin la API por lotes** (las descripciones en la tarjeta en tiempo real) pasa la rebaja y falla la importación: se pierden unas 215 descripciones.
- **La API por lotes sin la caché** pasa la importación y falla la rebaja con alrededor de un 21,5 % de errores: cuatro veces los textos, todos enviados al modelo, son unos 840 000 tokens por minuto.

La idea es esta: delante de un modelo alojado, cada petición repetida que respondes desde una caché son tokens que no gastas y límite que conservas, y cuando una respuesta nunca cambia, guárdala tanto como puedas. El trabajo que puede esperar no tiene que pasar por el límite en tiempo real.

## Lo que el simulador deja fuera

La calidad de la traducción no se simula, ni tampoco un cambio del glosario que dejaría mal las traducciones viejas (aquí una traducción nunca caduca). La ventana de entrega de la API por lotes no se simula como tiempo: una llamada por lotes tarda lo mismo que una en tiempo real, y en su lugar falla una llamada por lotes para una petición que alguien está esperando. La persistencia de Redis no se simula, así que una caché que se reinicia vuelve vacía. Los precios son los precios didácticos del registro para un modelo alojado de clase Sonnet, y la tarjeta acepta cualquier límite que escribas, por eso el problema los fija.

## Para probar

- Vuelve a poner el TTL de la referencia en 300 s y ejecuta "Un día normal". Compara el coste de la tarjeta en tiempo real.
- Haz que los Workers llamen a la tarjeta en tiempo real y ejecuta la prueba de la importación. Fíjate en cuándo empiezan los 429.
- Quita la caché y ejecuta la rebaja. Calcula los tokens por minuto a partir de 180 tokens × 77,6 textos por segundo.
