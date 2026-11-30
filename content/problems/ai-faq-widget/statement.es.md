# Widget de preguntas con IA para 1000 sitios

## El producto

Tu empresa vende un pequeño widget "Pregúntanos". Un cliente añade una etiqueta de script a su sitio web y aparece una burbuja de chat en todas sus páginas; los visitantes escriben una pregunta y reciben una respuesta escrita por un modelo de lenguaje alojado a partir de las preguntas frecuentes de ese sitio. Lo usan unos 1000 sitios, desde tiendas pequeñas hasta un gran minorista. Todos los sitios comparten tu única cuenta del modelo, con un único límite de tokens por minuto. Si un sitio se come ese límite, el widget deja de funcionar en todos los demás.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 200 peticiones/s |
| Latencia p95 | 5000 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Presupuesto | 36 000 $ al mes |

## El tráfico

- **Cargar el script del widget en una página** (93,75 %). Cada vista de página en cada sitio carga el script del widget y los ajustes del sitio: unos 40 KB, un archivo por sitio, el mismo para todos los visitantes. La petición puede pasar por una tarjeta de borde y se responde desde el Almacenamiento de objetos.
- **Un visitante hace una pregunta en uno de los sitios** (5 %). Preguntas de 998 de los sitios, cada uno con su propia clave de sitio. La petición puede pasar por una tarjeta de borde, llega a tus Servidores de aplicaciones, puede leer una caché (cache-aside) y, si falla la caché, el Servidor de aplicaciones llama al modelo y guarda la respuesta en la caché. Entre todos los sitios hay unas 200 000 redacciones distintas, y alrededor del 60 % de las preguntas significa lo mismo que una anterior.
- **Un visitante hace una pregunta en el sitio con más tráfico** (1 %). La misma ruta, con la clave del sitio del gran minorista. En el pico envía unas 2 preguntas por segundo él solo, y son visitantes reales.
- **Un script envía preguntas inventadas a través del widget de un sitio** (0,25 %). La misma ruta, con una clave de sitio más. Sus preguntas son aleatorias y casi nunca se repiten. Estas peticiones son abuso: rechazarlas está bien.

Una pregunta envía unos 400 tokens al modelo (800 en el p95: la pregunta, las instrucciones y las preguntas frecuentes del sitio) y recibe unos 80 (160 en el p95). Tu tarjeta de Inferencia de modelos es la API de Claude con sus valores por defecto: un Límite de peticiones por minuto de 4000 y un Límite de tokens por minuto de 400 000. Esos límites son el nivel de tu cuenta y no puedes subirlos (el simulador los aplica a cada tarjeta de API de Claude; el Inspector los muestra sin poder cambiarlos). Una llamada que pasa un límite se rechaza con un 429 y cuenta como petición fallida. El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay dos pruebas ocultas más, y solo ves sus nombres: **Un script inunda el widget de un sitio con preguntas inventadas** y **La hora de más tráfico: todos los sitios reciben 1,5 veces los visitantes**. Tu diseño tiene que pasar las tres.
