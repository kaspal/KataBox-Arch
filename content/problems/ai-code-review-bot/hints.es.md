## 1

El servicio Git espera 10 segundos, y una revisión tarda unos 3. Hoy va bien. ¿Qué le pasa al webhook cuando el modelo tarda 10 segundos, o rechaza llamadas durante un minuto? ¿Quién lo vuelve a intentar?

## 2

Cuenta tokens, no peticiones. 3 revisiones por segundo × unos 4080 tokens son unos 734 000 tokens por minuto: el 61 % de tu límite de tokens, mientras usas menos del 10 % del límite de peticiones. Si el proveedor baja ese límite, se rechazan muchas llamadas mientras dure el recorte. Responde al webhook en cuanto esté guardado en una cola, y deja que los Workers hagan la revisión. Los 3 reintentos por defecto de una cola se gastan en unos 7 segundos; un recorte que dura un minuto necesita reintentos que duren más.

## 3

Un AWS ALB delante de 2 Go App Servers que publican cada webhook en una Cola Amazon SQS con Reintentos máximos en 10 y una Cola de mensajes fallidos. 2 Celery Workers con 32 huecos cada uno la consumen y llaman a una tarjeta Claude API (Tipo de modelo Chat).
