# Bot de revisión de código en pull requests

## El producto

Tienes un bot de revisión de código que usan miles de equipos de software. Cuando alguien abre o actualiza una pull request, su servicio Git envía un webhook a tu servicio. Tu bot lee el diff con los archivos de alrededor, pide a un modelo de lenguaje alojado una revisión corta y publica los comentarios en la pull request a través de la API del servicio Git. El servicio Git espera hasta 10 segundos a que tu servicio responda al webhook. Si no recibe respuesta a tiempo, marca la entrega como fallida y no la vuelve a enviar, así que esa pull request nunca recibe una revisión.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 3 webhooks/s |
| Latencia p95 hasta completar | 30 s o menos (revisión publicada) |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Mensajes perdidos | Ninguno |
| Mensajes en la cola de fallidos | Ninguno |
| Presupuesto | 110 000 $ al mes |

## El tráfico

Hay un solo tipo de petición.

- **Revisar una pull request** (100 %). El webhook puede pasar por un balanceador de carga y llega a tus App Servers. Después la revisión necesita una llamada a una tarjeta de Inferencia de modelos con el Tipo de modelo en Chat, y una llamada a la API del servicio Git (`git-host`, unos 300 ms, hasta 1,5 s) para publicar los comentarios. El App Server puede hacer él mismo esas llamadas, o publicar el webhook en un broker para que un Worker las haga.

La latencia se mide hasta completar: desde que llega el webhook hasta que los comentarios están publicados. El servicio Git es tu tarjeta de Cliente: pon su Tiempo límite en 10 000 ms. Ese ajuste es del servicio Git, no tuyo.

El prompt es largo: el diff más el código de alrededor son unos 4000 tokens de media, 9000 en el p95. La revisión es corta, unos 80 tokens (160 en el p95). En un día normal el modelo responde en unos 3 s, y una pull request grande puede tardar el doble.

El modelo es la variante Claude API. Los límites de tu cuenta son **2000 peticiones por minuto** y **1 200 000 tokens por minuto**. No son una decisión de diseño: el simulador los aplica a cada tarjeta Claude API (el Inspector los muestra, de solo lectura). Una llamada que pasa un límite se rechaza con un error de límite (un HTTP 429). Usa el Modo de API en tiempo real. Los tokens son la mayor parte de la factura.

Una revisión que acaba en una Cola de mensajes fallidos se guarda, pero nadie la ve, así que el juez la cuenta: no se permite ninguna.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El proveedor recorta tu límite de tokens** y **La API del modelo se vuelve lenta**. Tu diseño tiene que superar las tres.
