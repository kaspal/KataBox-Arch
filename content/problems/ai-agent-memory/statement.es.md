# Almacén de memoria para agentes

## El producto

Llevas la capa de memoria de un agente personal de IA con 20 millones de usuarios. En cada turno, el runtime del agente le pide tres cosas a tu servicio de memoria. Recuerda memorias a largo plazo: datos que el usuario contó hace semanas ("soy alérgico a los cacahuetes", "mi hermana vive en Lyon"), encontrados por su significado con una búsqueda vectorial. Carga los últimos turnos de la sesión, el episodio que está a mitad de recorrer, por id de sesión. Y después del turno guarda el turno nuevo. El runtime del agente calcula él mismo el embedding de la consulta, así que tu servicio nunca llama a un modelo.

Los usuarios también configuran rutinas ("cada día laborable a las 9:00, planifica mi día"). Una rutina es un agente que ejecuta varios pasos de planificación, y cada paso recuerda memorias.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 1000 peticiones/s |
| Latencia p95 | 200 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 2500 $ al mes |

## El tráfico

- **Recordar memorias a largo plazo** (35 %). La petición puede pasar por un balanceador de carga, llega a tus Servidores de aplicaciones, y el Servidor de aplicaciones busca en una Base de datos vectorial las 20 memorias más cercanas del usuario. La clave de la petición es el usuario.
- **Cargar los últimos turnos de la sesión** (40 %). El Servidor de aplicaciones puede leer primero una caché (cache-aside) y, si falla, lee el episodio de un almacén de datos por id de sesión. Hay unos 5 millones de sesiones activas, algunas mucho más activas que otras (una popularidad Zipf de 0,9); un episodio ocupa unos 8 KB.
- **Guardar un turno** (25 %). El Servidor de aplicaciones escribe el turno (unos 4 KB) en el almacén que guarda los episodios y después, si el diseño tiene una caché, lo escribe también en ella, para que la siguiente carga lo vea.

Hay unos 800 millones de memorias a largo plazo en total (40 por usuario): pon "Vectores (millones)" en 800 en tus tarjetas de Base de datos vectorial. En el simulador, el tiempo de una búsqueda crece con el logaritmo de los vectores que guarda cada shard, y un poco con el número de shards cuyas respuestas combina: sobre 800 millones de vectores tarda unos 30 ms en un shard, y unos 29,5 ms repartida en 4. Cada shard ejecuta 16 búsquedas a la vez, y todas las memorias de un usuario están en un mismo shard. Un Servidor de aplicaciones mantiene ocupado su hueco mientras duran sus llamadas.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay una prueba oculta más, y solo ves su nombre: **A las 9:00, las rutinas programadas planifican para todos los usuarios**. Tu diseño tiene que pasar las dos.
