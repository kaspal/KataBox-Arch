# Análisis de documentos (PDF y escaneos)

## El producto

Llevas la recepción de documentos de una aseguradora. Los clientes presentan un siniestro subiendo sus papeles: facturas, recibos, informes médicos, en PDF o escaneados con el móvil. Para cada documento, un servicio de OCR convierte las páginas en texto, y un modelo de lenguaje lee el texto y saca los campos que necesita el siniestro (fechas, importes, proveedor, número de póliza). Los campos se guardan en la base de datos de siniestros, y el cliente los ve en la página del siniestro unos segundos después.

Algunos ficheros no se pueden leer de ninguna manera: una subida cortada, un PDF protegido con contraseña, un escaneo que es solo una página negra. Abrir uno falla siempre, por muchas veces que lo intentes. La mayoría de los días casi no hay. A veces se estropea el escáner de un socio y envía ficheros dañados durante horas. Un fichero dañado no debe desaparecer: alguien del equipo de siniestros tiene que verlo y pedirle al cliente una copia nueva.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Subidas en el pico | 6 documentos/s |
| p95 desde la subida hasta los campos guardados | 30 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Documentos perdidos | ninguno |
| Documentos legibles en una Cola de mensajes fallidos | ninguno |
| Presupuesto | 100 000 $ al mes |

## El tráfico

- **Subir un documento** (95 %). La aplicación del cliente envía el fichero a un Servidor de aplicaciones, que lo guarda en el Almacenamiento de objetos y publica el documento en una Cola, y luego responde. Un Worker toma el documento de la Cola, lee el fichero, llama al servicio de OCR, envía el texto a una tarjeta de Inferencia de modelos y guarda los campos en una base de datos SQL.
- **Subir un documento dañado** (5 %). El mismo camino, pero el Worker falla con el fichero cada vez que lo abre, antes de cualquier llamada al OCR o al modelo. En un día normal no hay ninguno.

El texto de un documento son unos 1500 tokens (4000 en el p95), y los campos extraídos unos 150 tokens (300 en el p95). El servicio de OCR es un proveedor externo (`ocr`): unos 1,5 s por documento en la mediana y 5 s en el p99. La cuenta del modelo permite 4000 peticiones y 2 000 000 de tokens por minuto (el "Límite de peticiones por minuto" y el "Límite de tokens por minuto" de la tarjeta): el simulador los aplica a cada tarjeta de API de Claude (el Inspector los muestra, sin poder cambiarlos). Un Worker ocupa su hueco durante la llamada al OCR y la llamada al modelo.

El tiempo medido va desde la subida hasta que los campos quedan guardados. Cuando un Worker falla con un documento, la Cola lo vuelve a intentar tras 1 s, luego 2 s, 4 s y así, duplicando hasta 32 s entre intentos, hasta sus "Reintentos máximos". Un documento que falla en todos los reintentos va a una Cola de mensajes fallidos si hay una conectada a la Cola; si no, se pierde. Un documento dañado debe acabar en la Cola de mensajes fallidos. Uno legible allí es un siniestro que nadie procesó, así que el juez lo cuenta. Mientras un documento no se guarda ni pasa a la Cola de mensajes fallidos no está terminado, y cuenta como tarde.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: 6 documentos legibles por segundo durante dos minutos.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El escáner de un socio envía ficheros dañados** y **El servicio de OCR cae durante 30 s**. Tu diseño tiene que superar las tres.
