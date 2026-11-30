## 1

Aquí pueden fallar dos cosas distintas. El voto de un espectador puede registrarse dos veces, y una avalancha de votos puede llegar más deprisa de lo que eres capaz de registrarlos. Míralas por separado: ¿cuál de las dos arregla un servidor más grande, y cuál no la arregla en absoluto?

## 2

«Leer si ya votó y después escribir el voto» deja un hueco entre las dos llamadas, y dos copias del mismo voto pueden colarse las dos por él. Una escritura que registra el voto solo si todavía no hay un voto de ese espectador en esa encuesta cierra el hueco: la segunda copia se rechaza. Para la avalancha, nadie necesita que su voto quede registrado en menos de 50 ms: una cola deja que los votos esperen unos segundos y se registren a un ritmo constante.

## 3

Haz que la Voting API (2 instancias Go detrás de un AWS ALB) publique los votos en una cola RabbitMQ, y encarga a 10 Workers Celery (tiempo de servicio 5 ms) registrarlos en una tabla DynamoDB. En la tabla, activa «Escrituras condicionales (comprobar y escribir en un paso)» y dale 16 particiones, para que siga el ritmo de los Workers mientras vacían la avalancha. La Voting API lee los totales de la misma tabla.
