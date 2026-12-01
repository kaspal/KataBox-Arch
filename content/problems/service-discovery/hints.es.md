## 1

Quien llama y tiene una respuesta guardada no necesita el registro, pero tampoco se entera de los cambios. ¿Qué decide el TTL cuando el registro está caído, y qué decide cuando la instancia que hay detrás de la respuesta está muerta?

## 2

Cada fallo empuja el TTL hacia un lado. Durante una caída del registro, quien ve caducar su respuesta no puede volver a buscar Pricing, así que un TTL mucho más corto que la caída hace fallar a casi todos. Después de que muere una instancia, quien llama la sigue llamando hasta que caduca su respuesta, así que un TTL de varios minutos sigue fallando durante minutos. Busca un TTL entre los dos: más largo que la caída de 20 s, y lo bastante corto para mover a todos en bastante menos de un minuto.

## 3

Usa una tarjeta DNS Route 53 como registro, con Routing en Failover y un TTL de 30 s. Conéctala primero al Go App Server principal en us-east y después a la copia en espera en us-west; las dos escriben en la Price DB (PostgreSQL) de us-east. Dale 4 instancias a la copia en espera: cada una de sus cotizaciones ocupa un hueco unos 150 ms.
