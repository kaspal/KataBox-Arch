## 1

Cuando sale a la venta una gran gira pasan dos cosas. Muchos más fans miran el plano de asientos, y cada visita es una lectura de 64 KB de una sola base de datos. Y muchos fans pulsan los mismos pocos asientos en el mismo segundo. ¿Adónde va cada una de esas cargas, y qué decide quién se queda el asiento?

## 2

Una retención que lee "libre" y luego escribe "mío" deja un hueco en el que otro fan puede hacer lo mismo. El almacén tiene que comprobar y escribir en un solo paso, para que solo gane la primera escritura: en Redis, eso es un set-if-not-exists con caducidad. El plano de asientos es una lectura que puede tener un segundo, así que no tiene por qué cargar solo la primaria: una copia de la base de datos puede repartirse esa carga.

## 3

Pon un AWS ALB delante de 6 Go App Servers. Guarda las retenciones en una Redis Cache con un TTL de 600 s y "Escrituras condicionales (comprobar y escribir en un paso)" activado. Usa PostgreSQL conectado con Replicate a una segunda tarjeta PostgreSQL como réplica de lectura.
