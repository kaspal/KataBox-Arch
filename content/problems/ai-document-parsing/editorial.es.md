# Editorial

## Adónde va la carga

Seis documentos por segundo es poco tráfico; lo que lleva tiempo es el trabajo de cada documento. Un Worker lee el fichero (unos 50 ms), espera al servicio de OCR (unos 1,5 s en la mediana) y luego espera al modelo: unos 1,1 s hasta el primer token, unos 0,3 s para leer 1500 tokens y unos 1,5 s para escribir 150 tokens a 100 tokens por segundo. Son unos 4,5 s por documento, así que hay unos 6 × 4,5 ≈ 27 documentos dentro de un Worker en cada momento. La cuenta del modelo queda lejos: 6 × 1650 × 60 ≈ 600 000 tokens por minuto de 2 000 000.

Lo difícil son los fallos, y hay dos tipos. Una caída del OCR es temporal: el mismo documento pasa en cuanto vuelve el servicio. Un fichero dañado es permanente: falla en todos los intentos. La Cola no los distingue, así que un solo ajuste, los "Reintentos máximos", tiene que servir para los dos.

La Cola espera 1, 2, 4, 8, 16 y luego 32 segundos entre intentos. Tras n reintentos, un documento ha esperado:

| Reintentos | Espera total |
| --- | --- |
| 3 | 7 s |
| 4 | 15 s |
| 5 | 31 s |
| 6 | 63 s |
| 8 | 127 s |

Para aguantar una caída de 30 segundos, las esperas tienen que sumar más de 30 segundos. Pero un documento dañado pasa todo ese tiempo fallando, y hasta su último intento no está terminado: cuenta como un documento que llega tarde.

## El diseño de referencia

Un cliente Web sube los ficheros a un Servidor de aplicaciones Go (2 instancias), que guarda el fichero en Amazon S3 y publica el documento en una Cola de Amazon SQS con los "Reintentos máximos" en 6, conectada a una Cola de mensajes fallidos. Dos Workers de Celery con una Concurrencia por instancia de 32 la consumen; cada uno lee el fichero de S3, llama al servicio de OCR y a una tarjeta de API de Claude, y guarda los campos en una base de datos de siniestros PostgreSQL.

Cuesta unos 76 183 $ al mes, el 76 % del presupuesto: 75 545 $ de tokens, 260 $ de PostgreSQL, 140 $ por el Servidor de aplicaciones y otros 140 $ por los Workers, 80 $ de S3 y 18 $ de SQS. Un día normal tiene un p95 de unos 7,5 s desde la subida hasta los campos guardados, sin errores. Los Workers están ocupados un 44 % del tiempo.

Cada propiedad cambiada respecto a su valor por defecto tiene un motivo:
- **Cola de mensajes fallidos conectada a la Cola.** Un documento dañado que falla su último intento se guarda allí para el equipo de siniestros, en vez de descartarse.
- **Reintentos máximos: 6.** 63 segundos de esperas, el doble de la caída más o menos. Con 5 (31 s) la referencia apenas supera la caída, con un segundo de sobra; con 4 (15 s), los documentos legibles se quedan sin intentos mientras el OCR está caído y acaban en la Cola de mensajes fallidos, y la prueba falla por ellos. En el otro extremo, 8 reintentos (127 s) mantienen cada documento dañado fallando más de dos minutos, y la prueba de los ficheros dañados llega a un p95 de unos 53,4 s.
- **Concurrencia por instancia: 32.** El valor por defecto, 8, da 16 huecos para unos 27 documentos en curso: la Cola crece durante toda la ejecución y un día normal llega a un p95 de unos 62,5 s. Un hueco pasa casi todo el tiempo esperando al OCR y al modelo, así que más huecos por instancia no cuestan nada más.

"El escáner de un socio envía ficheros dañados" dura tres minutos con cerca de uno de cada diez documentos dañado. Cada documento dañado falla en el Worker en unos 100 ms, antes de cualquier llamada al OCR o al modelo, así que los reintentos casi no les cuestan nada a los Workers. Tras su sexto reintento, unos 63 segundos después de la subida, pasa a la Cola de mensajes fallidos. Acaban allí unos 90 a 95 documentos dañados, por debajo de los 160 que admite la prueba (admite los dañados, porque ahí es donde deben estar). Los documentos legibles no se retrasan: el p95 es de unos 7,8 s, y no se pierde nada.

"El servicio de OCR cae durante 30 s" hace fallar todas las llamadas al OCR de los 20 a los 50 segundos (cada una tras un tiempo de conexión de 1 segundo). Los Workers están ocupados un 53 % del tiempo, con las llamadas que fallan y los reintentos. Cada documento legible que falla sigue dentro de sus 63 segundos de reintentos cuando vuelve el servicio, y pasa entonces. Esta prueba admite un p95 de 75 s, porque durante una caída los documentos tienen que esperar; la referencia tiene unos 44,7 s, sin errores, sin nada perdido y nada en la Cola de mensajes fallidos.

Para el reto de coste no hay objetivo: la búsqueda no encontró nada más barato que la referencia por un margen útil (su mejor prueba costaba el 100 % de ella). Los tokens son el 99 % de la factura.

## Por qué falla el primer intento

Un primer intento habitual es la misma tubería con los valores por defecto de la Cola: 3 reintentos y sin Cola de mensajes fallidos. Cuesta los mismos 76 183 $ y supera un día normal igual que la referencia.

Los ficheros dañados lo rompen. Cada uno falla, espera 1, 2 y 4 segundos, falla su tercer reintento y no tiene adónde ir, así que se descarta. Se pierden unos 106 documentos en tres minutos, y no queda nada que le diga al equipo de siniestros a qué siniestros les falta un papel. La caída del OCR también lo rompe, por un segundo motivo: 7 segundos de reintentos son mucho menos que 30 segundos de caída, y se pierden unos 109 documentos legibles.

Arreglar solo una mitad tampoco funciona:
- **Una Cola de mensajes fallidos con 3 reintentos** supera los ficheros dañados, pero en la caída los documentos legibles gastan sus intentos y acaban en la Cola de mensajes fallidos: siniestros que nadie procesó.
- **20 reintentos y sin Cola de mensajes fallidos** aguantan la caída, pero ahora un documento dañado falla durante minutos antes de descartarse por fin. La prueba de los ficheros dañados llega a un p95 de más de un minuto, frente a 30 s.

La idea es esta: los reintentos son para los fallos que se pasan, y una cola de mensajes fallidos es para los que no. Dimensiona los reintentos a partir de las esperas para que duren más que las caídas que esperas, no mucho más, y dale a cada mensaje un sitio adonde ir tras su último intento, donde una persona pueda verlo.

## Lo que el simulador deja fuera

Un fichero dañado falla en el Worker en cuanto se abre; uno real podría avanzar en parte por el OCR (y cobrarse) antes de fallar. Las colas reales suelen contar entregas en vez de reintentos (el `maxReceiveCount` de SQS), y su espera la marca el tiempo de visibilidad en vez de una duplicación fija. Una tubería real también distinguiría los dos fallos: un fichero que no se puede abrir no necesita ningún reintento y puede ir directo a la Cola de mensajes fallidos, mientras que un tiempo de espera del OCR recibe todas las esperas. Aquí nadie lee la Cola de mensajes fallidos; en la práctica, pon una alerta sobre ella y dale al equipo de siniestros una forma de volver a procesar un documento cuando esté arreglado. Los precios del OCR no se simulan, y la calidad de la extracción no se mide en absoluto.

## Para probar

- Pon los "Reintentos máximos" en 4 y ejecuta la caída del OCR. Luego prueba con 5, y compara la espera total con la caída.
- Pon los "Reintentos máximos" en 8 y ejecuta los ficheros dañados. Calcula cuánto tiempo pasa ahora fallando un documento dañado.
- Quita la Cola de mensajes fallidos y cuenta los documentos perdidos en cada prueba oculta.
