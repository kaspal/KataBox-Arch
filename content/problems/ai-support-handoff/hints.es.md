## 1

¿Qué necesita oír de verdad el cliente que pidió una persona? ¿"Tu número de ticket es el 4182", o "una persona te responderá pronto"? ¿Y qué le pasa a la petición de ese cliente cuando el helpdesk tarda 20 s en responder y el cliente se rinde a los 5?

## 2

El ticket no tiene que existir antes de responder al cliente; tiene que existir, tarde o temprano, seguro. Pon el paso a una persona en una Cola y deja que un Worker abra el ticket. Así un helpdesk lento solo hace esperar al Worker, y un helpdesk caído hace que el Worker reintente. Cuenta los reintentos: una caída de 45 s tiene que caber dentro de ellos.

## 3

Mantén los Servidores de aplicaciones Go (2 instancias) llamando a una tarjeta de Inferencia de modelos API de Claude con sus valores por defecto. Publica los pasos a una persona en una Cola Amazon SQS con Reintentos máximos 10, consumida por un Worker Celery con sus valores por defecto que llama al helpdesk.
