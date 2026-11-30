## 1

Compara lo que permite la cuenta con lo que llega. Una llamada usa unos 1200 + 120 = 1320 tokens. A 25 llamadas por segundo, ¿qué parte de los 3 000 000 de tokens por minuto es eso? Ahora piensa qué pasa cuando un tipo de petición se multiplica por treinta.

## 2

El mismo anuncio en el mismo idioma da el mismo prompt, byte a byte, así que la respuesta del modelo se puede guardar y entregar al siguiente huésped. Basta una caché normal de claves exactas: no hay nada que comparar por significado. Los anuncios destacados son solo 400 prompts, así que una caché responde casi todos, por muchos huéspedes que los abran. Piensa cuánto tiempo puede quedarse una traducción en la caché.

## 3

Usa una tarjeta de Servidor de aplicaciones Go (sus 2 instancias por defecto) detrás del Cliente web, y una tarjeta de Inferencia de modelos API de Claude con sus valores por defecto. Lee de una Caché Redis con 2 GB de memoria y un TTL de 3600 s, en su Modo por defecto "Claves exactas". Si falla la caché, el Servidor de aplicaciones llama al modelo y la respuesta llena la caché.
