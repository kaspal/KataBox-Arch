# Editorial

## Adónde va la carga

Empieza por el precio de un pie de foto. Una foto son unos 1600 tokens de prompt y su pie de foto unos 60. A los precios didácticos (2 $ por millón de tokens de entrada, 10 $ por millón de tokens de salida), son unos 0,0032 $ por la imagen y 0,0006 $ por el pie de foto: unos 0,0038 $ por foto en tiempo real, y la imagen es más de cuatro quintas partes. Una tarea de texto tiene un prompt corto y una respuesta más larga; una tarea de visión es al revés, y el prompt no se puede acortar sin hacer la foto más pequeña.

Doce fotos por segundo durante un mes son unos 31 millones de fotos. En tiempo real son unos 31 millones × 0,0038 $ ≈ 118 000 $ al mes, frente a un presupuesto de 80 000 $. En modo por lotes el precio por token es la mitad: unos 59 000 $.

Los límites del proveedor no son el problema aquí: 12 fotos por segundo de unos 1660 tokens son unos 1 200 000 tokens por minuto, por debajo de los 4 000 000 de la cuenta, y las 24 por segundo del festivo siguen por debajo.

El límite que sí tienes que dimensionar son tus propios Workers. Una llamada tarda algo más de 2 segundos (1100 ms hasta el primer token, unos 320 ms para leer 1600 tokens de prompt, unos 600 ms para escribir 60 tokens a 100 tokens por segundo), más la lectura de la foto. A 12 fotos por segundo son unas 25 a 30 llamadas en curso, y el doble durante el festivo.

## El diseño de referencia

Un Planificador Airflow publica cada foto nueva en una Cola de Amazon SQS con los "Reintentos máximos" en 10, conectada a una Cola de mensajes fallidos. Dos Workers de Celery con una Concurrencia por instancia de 32 (64 huecos) la consumen. Cada Worker lee la foto de Amazon S3, llama a una tarjeta de Inferencia de modelos de la API de Claude con el "Modo de API" en "Lotes (más barato, más lento)" y escribe el pie de foto en una tabla de DynamoDB.

Cuesta unos 60 461 $ al mes, el 76 % del presupuesto: 60 163 $ de tokens, 140 $ de los Workers, 90 $ de lecturas de S3, 37 $ de SQS, 20 $ del Planificador y 10 $ de DynamoDB. Un día normal tiene un p95 de unos 2,9 s desde que se encola hasta que se guarda, sin errores y sin nada perdido. Los Workers están ocupados un 42 % del tiempo.

Cada propiedad cambiada respecto a su valor por defecto tiene un motivo:
- **Modo de API: Lotes.** La mitad del precio por token, y las fotos están marcadas como trabajo que puede esperar. Esta sola propiedad es la mitad de la factura.
- **Concurrencia por instancia: 32.** El valor por defecto, 8, da 16 huecos para unas 27 llamadas en curso: la Cola crece durante toda la ejecución, y un día normal ya incumple el plazo (p95 de unos 62,5 s). Con 16, el día normal pasa, pero el festivo llega a un p95 de unos 51,3 s, demasiado cerca de 60. Un hueco de Worker pasa casi todo el tiempo esperando al modelo, así que más huecos por instancia no cuestan nada más.
- **Reintentos máximos: 10.** Con el valor por defecto, 3, las esperas suman unos pocos segundos, mucho menos que una caída de 30 segundos: las fotos fallan en todos los intentos y acaban en la Cola de mensajes fallidos, y la prueba de la caída falla por ellas.

"El doble de subidas después de un festivo" duplica las fotos a partir de los 20 segundos, durante 60 segundos. Los Workers están ocupados un 67 % del tiempo y el p95 es de unos 3,1 s.

"El proveedor del modelo cae durante 30 s" para la tarjeta del modelo de los 20 a los 50 segundos. Todas las llamadas de esa ventana fallan, y la Cola vuelve a intentar cada foto tras una espera cada vez más larga. Con 10 reintentos, una foto sigue en la Cola cuando el proveedor vuelve, y entonces recibe su pie de foto. El p95 es de unos 38,1 s, por debajo del plazo de 60 segundos, sin errores, sin nada perdido y nada en la Cola de mensajes fallidos.

Para el reto de coste no hay objetivo: la búsqueda no encontró nada más barato que la referencia por un margen útil (su mejor prueba costaba el 100 % de ella). Los tokens son el 99,5 % de la factura, y el modo por lotes ya los ha reducido a la mitad.

## Por qué falla el primer intento

Un primer intento habitual es la misma tubería con el modelo en tiempo real, el valor por defecto de la tarjeta. Es igual de rápido (el mismo p95 de unos 2,9 s en un día normal), nunca choca con un límite de tasa y aguanta la caída con los mismos reintentos. Pero cuesta unos 120 624 $ al mes, el 151 % del presupuesto, así que todas las pruebas quedan Sobre presupuesto: 120 327 $ son tokens, el doble que en la referencia.

Ningún otro cambio lo baja. Los Workers, la Cola y los almacenes cuestan juntos unos 300 $; los tokens son todo lo demás, y el tráfico decide cuántos hay. Solo su precio se puede mover.

La idea es esta: cuando nadie espera una respuesta, el tiempo real te vende una velocidad que no usas, a precio completo. El trabajo de visión hace la diferencia grande, porque cada petición lleva una imagen entera como prompt. Marca el trabajo que puede esperar, mándalo por la API por lotes y dimensiona tus propios Workers para las llamadas en curso.

## Lo que el simulador deja fuera

Una API por lotes real no responde en segundos: envías un lote y recibes los resultados más tarde, dentro de una ventana que fija el proveedor (a menudo de hasta 24 horas). En el simulador una llamada por lotes tarda lo mismo que una en tiempo real: la ventana de entrega no se simula como tiempo, y solo el trabajo marcado como capaz de esperar puede usar el modo por lotes. Por eso funciona el plazo a escala de 60 segundos; en un trabajo real, comprueba que la ventana del proveedor cabe en tu plazo. Las APIs por lotes reales también reciben las peticiones en ficheros con muchas fotos a la vez, con sus propios límites, que no se simulan. Aquí los tokens de una imagen tienen un tamaño fijo; los proveedores reales los cuentan a partir del tamaño de la imagen. La calidad de los pies de foto no se simula en absoluto, y el coste mensual es el ritmo de la ejecución mantenido durante un mes.

## Para probar

- Cambia el modelo a "Tiempo real" y mira la factura de tokens. Luego calcula qué parte del precio de una foto es la imagen.
- Vuelve a poner la Concurrencia por instancia de los Workers en 8 y ejecuta "Las subidas de un día normal". Compara las llamadas en curso con los huecos.
- Pon los "Reintentos máximos" de la Cola en 3 y ejecuta la prueba de la caída. Mira qué llega a la Cola de mensajes fallidos.
