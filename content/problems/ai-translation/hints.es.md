## 1

Cuenta los tokens. Un texto corto usa unos 180 tokens y una descripción unos 3000. ¿Cuántos tokens por minuto envía al modelo un día normal, y cuántos una rebaja con cuatro veces el tráfico? Compara los dos con 450 000.

## 2

La mayoría de los textos cortos ya se tradujeron antes, palabra por palabra, y una traducción no caduca. Una caché delante del modelo que guarda las respuestas mucho tiempo responde casi todos sin llamar al modelo. Las descripciones son otro problema: nadie las espera, así que no necesitan la API en tiempo real ni su límite por minuto.

## 3

Pon una Caché Redis entre un Servidor de aplicaciones Go y una tarjeta de API de Claude en tiempo real, con un TTL de 86 400 s (un día). Envía las descripciones por una Cola Amazon SQS a Workers Celery (3 instancias, Concurrencia por instancia 64) que llamen a una segunda tarjeta de API de Claude con el "Modo de API" en "Lotes (más barato, más lento)".
