## 1

Aquí hay dos tipos de fallo. Una caída del OCR es temporal: vuelve a intentarlo más tarde y el documento pasa. Un fichero dañado es permanente: todos los intentos fallan igual. ¿Qué hace tu Cola con cada tipo, y adónde va un documento después de su último intento?

## 2

Conecta una Cola de mensajes fallidos a la Cola, para que un documento que falla en todos los intentos se guarde para el equipo de siniestros en vez de perderse. Luego elige los "Reintentos máximos" a partir de las esperas: suma 1 + 2 + 4 + … segundos hasta que las esperas duren más que una caída de 30 segundos. No te pases mucho: un documento dañado sigue contando como tarde hasta que termina su último intento.

## 3

Servidor de aplicaciones de subida → Amazon S3 y → Cola de Amazon SQS (Reintentos máximos 6), con una Cola de mensajes fallidos conectada → Consume → Workers de Celery, 2 instancias con una Concurrencia por instancia de 32 → S3, la API de Claude y una base de datos de siniestros PostgreSQL. Seis reintentos esperan 1 + 2 + 4 + 8 + 16 + 32 = 63 segundos en total.
