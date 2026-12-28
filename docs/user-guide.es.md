# Guía de usuario de KataBox Arch

KataBox Arch es una aplicación de escritorio para practicar diseño de sistemas. Colocas componentes de productos reales (PostgreSQL, Redis, Kafka, NGINX y muchos más) en un lienzo libre, los conectas y ejecutas una simulación de tráfico que anima cada petición. Cuando trabajas en un problema, la app califica tu diseño frente a los objetivos del problema.

Todo funciona en tu ordenador, sin conexión. Esta guía describe el aspecto de la versión 1.0 y usa los nombres de botones y pestañas de la app en español. También está en [inglés](user-guide.md) y en [portugués de Brasil](user-guide.pt-BR.md).

## Primeros pasos

1. **Abre la app.** Llegas a **Inicio**, con un pequeño sistema en marcha. La primera vez, Inicio te ofrece un recorrido: **Empezar el recorrido** reproduce «Hola, tráfico», un ejemplo breve que muestra el lienzo, una ejecución en vivo y las cifras en un minuto y medio, más o menos. **Ahora no** oculta la oferta; el recorrido sigue disponible en **Ejemplos**.
2. **Lee una primera lección.** Abre **Aprender** en la barra de la izquierda y pulsa **Empezar la lección**. Avanza con el botón que dice cuál es el siguiente paso, o con las flechas del teclado, y mira cómo cambia el dibujo. Algunos pasos preguntan primero. **Abrir en el Sandbox** te da el diseño de la lección para que lo cambies y lo ejecutes tú.
3. **Resuelve tu primer problema.** Abre **Problemas**, elige **#1 Acortador de URLs** (Fácil) y pulsa **Empezar**. El lienzo se abre con la pestaña **Enunciado** a la derecha. Lee los objetivos y monta un primer diseño: arrastra un **Cliente**, un **Balanceador de carga**, un **Servidor de aplicaciones** y una **Base de datos SQL** desde la **Biblioteca** al lienzo y conéctalos en ese orden.
4. **Ejecútalo.** Elige una prueba en el selector de pruebas y pulsa **Ejecutar**. Observa cómo viajan las peticiones: las bolas naranjas van, los anillos azules vuelven y las cruces rojas han fallado. La pestaña **Métricas** tiene las cifras.
5. **Envíalo.** Pulsa **Enviar**. Los **Resultados** muestran todas las pruebas, incluidas las ocultas, y una puntuación sobre 100. Pulsa una prueba para volver a verla sobre tu diseño: si ha fallado, empieza justo antes de que se torciera. **Qué probar** tiene una pista. Corrige el diseño y vuelve a enviarlo.

## Cómo moverte por la app

La barra de la izquierda tiene las páginas principales: **Inicio**, **Aprender**, **Problemas**, **Sandbox**, **Guía**, **Ejemplos** y **Progreso**, con **Buscar** y **Ajustes** abajo.

**Cada imagen es un sistema de verdad.** Siempre que la app muestra un diseño, es la misma imagen viva: piezas sólidas, cables y bolitas que viajan como viajan las peticiones. Puedes verla de lado (**Iso**) o desde arriba (**2D**). Consulta [Cómo leer la imagen](#cómo-leer-la-imagen).

**Aprender** reúne todo lo que enseña: la lección con la que seguir; lo que te espera **Hoy** (la kata diaria, los repasos, los problemas resueltos que toca volver a resolver y el siguiente paso del itinerario que sigues); **Ponlo en práctica** (la práctica de las lecciones, Haz crecer un sistema, la historia, Encuentra el fallo, Repeticiones de caídas, Días de juego y Ejercicios de estimación); las **Lecciones** en 13 módulos; los **Itinerarios**; las guías de decisión; y **Consúltalo** (la Guía, Las piezas en acción, los Patrones, la Chuleta de números y el Glosario).

Algunas páginas se abren desde otras:

- **Las piezas en acción**, **Patrones**, la **Chuleta de números** y el **Glosario**: en la parte superior de la Guía y en Aprender.
- **¿Cuál necesito?** (guías de decisión): en la página de la Guía.
- **Repaso**, **Itinerarios**, **Ejercicios de estimación**, **Encuentra el fallo**, **Repeticiones de caídas**, **Días de juego**, la **Historia** y la **Kata diaria**: en Aprender.
- **Aula** e **Importar paquete…**: en **Más**, en la página Problemas.
- **Modo entrevista**: **Practicar como entrevista**, junto a un problema en la página Problemas, o desde su Enunciado (ver Modo entrevista).
- **Insignias**: la pestaña **Insignias** de la página Progreso.

**Búsqueda y comandos.** Pulsa **Ctrl+K** en cualquier sitio, o **Buscar** en la barra. Escribe parte de un nombre para ir a una página, crear, abrir o guardar un diseño, abrir un archivo reciente, abrir una lección, una tarea de práctica, una entrada de la Guía o un patrón, añadir un componente al lienzo, o cambiar el tema o el idioma. La búsqueda ignora tildes y signos de puntuación.

## Inicio

Inicio tiene, de arriba abajo:

- **Un sistema en marcha.** **Tráfico normal**, **Un servidor cae** y **Autoescalado** cambian lo que le pasa. **Nuevo diseño** empieza un diseño en blanco, **Ver una ejecución** reproduce el primer ejemplo y **Abrir…** abre un archivo `.kbarch`. **Buscar cualquier cosa** es la misma búsqueda que Ctrl+K.
- **Qué hacer ahora**, al lado, cuando corresponde:
  - **Tu lección**: la que dejaste abierta, en su paso, o la siguiente.
  - **Para repasar**: cuántas preguntas de cuestionario falladas tocan hoy (ver Repaso).
  - **Continuar**: el último problema en el que trabajaste, con una imagen de tu diseño.
  - **Siguiente recomendado**: si sigues un itinerario, su siguiente paso pendiente, con tu avance («2 de 9 hechos»). Si no, el siguiente problema que aún no has resuelto.
  - **Kata diaria**: cuánto llevas hecho de la kata de hoy (ver Kata diaria).
  - **Toca volver a resolver**: problemas resueltos a los que les toca volver (ver Después de resolverlo).
  - **Racha**: cuántos días seguidos has terminado la kata diaria, con una franja de los últimos siete días.
  - **Cálculo rápido**: abre los **Ejercicios de estimación**, con cuántos has hecho («12 de 416 ejercicios hechos»).
- **Mira cómo funciona**: hasta cinco ejemplos: el recorrido de bienvenida hasta que lo hayas visto, luego los ejemplos que aún no has visto y después el resto, en un orden que cambia una vez al día. **Todos los ejemplos** abre la lista completa.
- **Diseños recientes**: los archivos que has abierto o guardado. **Abrir** vuelve a abrir uno; **Olvidar** lo quita de la lista (el archivo no se toca). Un archivo que se ha movido o borrado muestra «Archivo no encontrado».

## Problemas

**Problemas** lista 170 problemas incluidos, en tres bloques. **Básico** tiene 90 en seis series de 15: serie 1 (#1–#15, de Acortador de URLs a Juez en línea), serie 2 (#16–#30, de Miniaturas de imágenes a Bolsa con casamiento de órdenes), serie 3 (#31–#45, de Proxy de una API del tiempo a Detección de fraude en pagos), serie 4, funciones de producto (#46–#60, de Vistas previas de enlaces a Newsletter para 50 millones de lectores), serie 5, plataformas e infraestructura (#61–#75, de Monitor de disponibilidad a Migración de esquema sin parada) y serie 6, escala y resiliencia (#76–#90, de Wiki con muchas lecturas a Libro mayor bancario en varias regiones). **Sistemas de IA** e **Ingeniería de datos** tienen 40 cada uno, en dos series de 20. Cada fila muestra el número, el título, lo que enseña, la dificultad, si lo has resuelto, tu mejor puntuación y cuántos ejercicios de estimación has hecho para ese problema.

**Pulsa un problema para verlo** a la derecha: una imagen de tu diseño (o, antes de empezar, de un primer borrador que aún no es lo bastante bueno), lo que pide, sus objetivos y sus temas. **Empezar** lo abre, igual que Intro y el doble clic. En una ventana estrecha la imagen se oculta y un clic abre el problema.

Para acotar la lista:

- El cuadro de búsqueda busca en los títulos, en lo que enseñan y en sus temas, en español y en inglés.
- Los botones de dificultad: **Todos**, **Fácil**, **Media**, **Difícil**.
- **Temas** abre la lista de temas (por ejemplo `#caching`), agrupados en ocho familias: Escala, Datos, Asíncrono, Fiabilidad, Tiempo real, Latencia, Coste, y Seguridad y abuso. Busca en ella y marca los que quieras: se muestra cualquier problema que tenga alguno. Los temas elegidos aparecen como chips junto a los filtros; pulsa un chip para quitarlo.
- **Origen** (**Todos**, **Incluidos**, **Paquetes**) aparece cuando has instalado un paquete de problemas. Los problemas de un paquete llevan una marca: «Del paquete <nombre>».

En la parte superior de la página:

- **Continuar: <título>** vuelve a abrir el último problema en el que trabajaste.
- **Sorpréndeme** abre un problema que aún no has resuelto.
- **Escribe el tuyo** abre tus propios problemas (ver Escribir tus propios problemas).
- **Más** tiene **Aula** e **Importar paquete…** (ver Paquetes de problemas).

**Retos de coste.** Algunos problemas tienen un segundo objetivo, «mismo SLO, mitad de coste» (u otra fracción):
superar todas las pruebas con un presupuesto mensual menor que el de la referencia. El reto se abre cuando has
resuelto el problema; el filtro **Reto de coste** lista los problemas que lo tienen, y **Enviar como reto de coste**
juzga tu diseño frente a él. Cada reto está demostrado por un diseño que lo cumple, y solo se ofrecen objetivos del
80 % del coste de la referencia o menos.

Las **Repeticiones de caídas** (en Aprender y en el itinerario Respuesta a incidentes) son 20 tipos
conocidos de incidente, contados con sencillez: mira cómo falla el diseño tal como era y luego pulsa **Arreglarlo**
para que supere el incidente, un día normal y la réplica. Cada repetición resume un fallo habitual; no es el registro
de la caída de una empresa concreta.

## Resolver un problema

Un problema se abre con la misma disposición que el Sandbox, con una pestaña **Enunciado** en el panel lateral. Tu diseño se guarda solo como borrador mientras trabajas, así que puedes irte y volver. No necesitas guardar un archivo salvo que quieras uno.

### El enunciado

La pestaña **Enunciado** reúne todo lo que te dice el problema:

- **El planteamiento**: qué construyes y qué importa.
- **Objetivos**: **Tráfico pico**, **Latencia p95**, **Latencia p99** (solo en los problemas que la fijan), **Disponibilidad** y **Presupuesto** al mes. Al lado está el enlace a la **Chuleta de números**.
- **Estima primero**: los ejercicios de estimación del problema, plegados hasta que los abres, con un recuento como «1 de 2 estimadas». Nunca cuentan para tu puntuación.
- **Practícalo como una entrevista**: inicia el modo entrevista con este problema (solo en los problemas incluidos; ver Modo entrevista).
- **Tráfico**: los tipos de petición y su parte de la carga.
- **Proveedores externos**, en los problemas que llaman a uno (por ejemplo, un proveedor de pagos): su latencia mediana y p99 y su límite de peticiones.
- **Pruebas**: cada prueba con su nombre y su duración. Algunas están marcadas como **oculta**: ves su nombre, pero no su tráfico ni sus fallos, hasta que resuelves el problema.
- **Relacionado en KataBox**: temas de Learn y problemas de KataBox que practican los algoritmos que hay detrás. KataBox es una app aparte. Pulsa un título para abrir esa página en KataBox, si está instalado (en Windows). Si no lo está, el recuadro dice «KataBox no está instalado, así que no se puede abrir.». En otros sistemas dice «Abrir KataBox aún no es posible en este sistema.».
- **Pistas**: tres por problema, que se desbloquean de una en una con **Mostrar la pista 1**, **Mostrar la pista 2** y **Mostrar la pista 3**. Cada una revela un poco más.
- **Solución comentada**: la solución explicada. Aparece cuando has resuelto el problema.

### Ejecutar y Enviar

**Ejecutar** reproduce una prueba en vivo sobre el lienzo. Elígela en el selector de pruebas que hay junto a Ejecutar. El selector muestra las pruebas visibles; las ocultas solo aparecen ahí cuando las repites desde los Resultados.

**Enviar** juzga el diseño en todas las pruebas, también las ocultas. Mientras trabaja, el botón dice **Evaluando…**. Después se abren los **Resultados** junto a tu diseño:

- Cuántas pruebas has superado, como «3 de 4 pruebas superadas», y lo que cuesta el diseño al mes.
- **Pruebas**: cada prueba con una marca o una cruz y su cifra. **Pulsa una para verla** sobre tu propio diseño, también las ocultas. Una prueba fallida empieza unos dos segundos antes del momento en que se torció, con la pieza que cedió seleccionada. Cada prueba fallida dice qué límite rompió y por cuánto («p95 de 1,2 s, por encima del límite de 300 ms»). La que estás viendo dice además qué pieza cedió y cuándo («PostgreSQL no dio abasto desde los 34 s.»), tiene **Ver el momento** para verlo otra vez, y **Todos sus números**.
- **Qué probar**, cuando ha fallado una prueba: tu última pista, o la siguiente por desbloquear.
- **Puntuación**, dividida en **Corrección**, **Coste** (el tuyo frente al de la referencia) y **Margen de latencia**, más tu mejor puntuación en este problema.
- **Comparado con tu ejecución anterior**, a partir de tu segundo envío del mismo problema: el veredicto de cada prueba en la **Ejecución anterior** y en **Esta ejecución**, **Qué cambió** en el diseño (piezas añadidas, quitadas o cambiadas) y **Dónde se movió el coste (al mes)**, una cascada del coste mensual anterior al nuevo. La ejecución anterior solo se guarda en memoria, mientras la app siga abierta.
- Cuando el problema está resuelto, aquí también está **Comparar con la referencia**.

**Volver al diseño** cierra los Resultados; el botón **Resultados** los vuelve a mostrar hasta que cambies el diseño. La primera vez que superas todas las pruebas, dicen «¡Resuelto! La solución comentada ya está en la pestaña Enunciado.».

### ¿Qué preguntaría un revisor?

Después de enviar, los resultados tienen dos pestañas. **Pruebas** es lo de siempre. **Preguntas** muestra lo que preguntaría un revisor sobre tu diseño. Una pregunta nunca cambia tu puntuación, tus insignias ni tus intentos.

- **Sobre tu diseño.** La app apaga tus piezas, una por una y durante un rato, en una ejecución aparte en segundo plano. Si fallan peticiones, queda trabajo sin hacer o se pierden mensajes, hay una pregunta: «Tienes una sola base de datos. ¿Qué pasa si se cae?» Púlsala y el lienzo reproduce justo esa ejecución con tu diseño y los números medidos.
- **Tu respuesta.** **Añadir otra** selecciona la pieza para que la cambies. **Lo hace mi hosting**, **Acepto el riesgo** y **Se me olvidó** también son respuestas; la app las recuerda para este diseño y puedes retirarlas.
- **Sobre el problema.** Dos o tres preguntas que ninguna prueba hace: dos pedidos para el último asiento, una publicación borrada, una noche con dos veces las dos y media. Piensa primero y luego pulsa **Ver la respuesta**. Los números de una respuesta salen del enunciado y del diseño de referencia.
- **Antes de resolverlo** ves las preguntas, pero no las respuestas, los números ni las marcas en el lienzo.
- No hay preguntas en las entrevistas, los trabajos asignados, los ejercicios, las repeticiones ni la historia.

### Modo estricto

Con el problema resuelto, los resultados pueden ofrecer el **Modo estricto**. Cada pieza se pierde una vez, cada una en su propia ejecución: si hay una sola, se cae; si tiene varias copias, pierde una. Tu diseño tiene que sobrevivir a todas las pérdidas, pasar las pruebas normales y respetar el presupuesto. La lista muestra cómo le fue a cada pieza, y cuáles se omitieron y por qué. Si sobrevive a todo, consigues la insignia **Modo estricto**. Tu puntuación no cambia en ningún caso. Los problemas para los que no se conoce un diseño así dentro del presupuesto no lo ofrecen.

### Después de resolverlo

El Enunciado gana una sección **Comparar**:

- **Comparar con la referencia** abre tu diseño junto al diseño de referencia. **Lado a lado** los muestra en dos paneles que hacen zoom y se desplazan a la vez; **Superpuestos** dibuja la referencia tenue detrás del tuyo.
- **Coste frente a latencia** sitúa cada ejecución que enviaste (coste al mes frente a p95) junto a los diseños de referencia e ingenuo, con el presupuesto y el objetivo de p95 como líneas y tu mejor ejecución marcada. Abajo a la izquierda es mejor: más barato y más rápido. Progreso › Historial tiene el mismo gráfico para cualquier problema.
- **¿Y si…?** lista los giros del problema. Cada uno lo cambia de una forma (diez veces el tráfico, una región perdida, la mitad del presupuesto, una norma de datos de la UE, la caída de un proveedor, una prueba más dura) y se abre con tu propio diseño aceptado en el lienzo. Un giro es un problema propio: tiene sus pruebas, su puntuación y sus insignias.

### Modo entrevista

El modo entrevista convierte un problema en una entrevista de prueba con tiempo. No usa IA: la puntuación sale del mismo juez que Enviar y de una rúbrica fija, así que el mismo diseño y las mismas preguntas obtienen siempre la misma puntuación. Con la revisión con IA configurada, también puedes elegir un [entrevistador IA](#entrevistador-ia).

1. **Empieza.** Pulsa **Practicar como entrevista** junto al problema en la página Problemas, o **Practícalo como una entrevista** en su Enunciado. Se abre la página «Entrevista: <título>», con un reloj de 45 minutos en la esquina.
2. **Pregunta por los requisitos.** En **1. Pregunta por los requisitos** ves once preguntas que podrías hacerle al entrevistador, como «¿Cuánto tráfico hay en el pico?» o «¿Qué colores debe usar la aplicación?». **Preguntar** muestra la respuesta, sacada del enunciado. Las preguntas que dan forma al diseño suman puntos; las demás restan un poco, como el tiempo que les dedicarías en una entrevista real.
3. **Diseña y ejecuta.** **Empezar a diseñar** te lleva al lienzo del problema. Una barra **Modo entrevista** arriba muestra el reloj y **Terminar y puntuar**. Monta y ejecuta el diseño como siempre. **Salir** termina la entrevista sin puntuación.
4. **Lee el balance.** **Terminar y puntuar** juzga el diseño en todas las pruebas, también las ocultas, y abre el **Balance**: una **Puntuación** sobre 100 y una línea por punto, marcada como **Bien** o **Por mejorar** (preguntas que no hiciste, preguntas sin relación con el diseño, pruebas fallidas, coste frente al presupuesto, piezas clave que faltan y el tiempo usado). **Intentarlo de nuevo** empieza una entrevista nueva del mismo problema; **Volver al problema** sale.

La rúbrica:

| Parte | Puntos | Cómo se gana |
| --- | --- | --- |
| Requisitos cubiertos | 25 | En proporción a las preguntas que dan forma al diseño que hiciste, menos 3 por cada pregunta sin relación (nunca por debajo de 0). |
| SLO cumplidos (pruebas superadas) | 35 | En proporción a las pruebas superadas. |
| Coste frente al presupuesto | 20 | Los 20 dentro del presupuesto, 10 hasta 1,5 veces el presupuesto, ninguno por encima. |
| Piezas clave presentes | 20 | En proporción a los componentes clave del diseño de referencia que usa tu diseño. |

El reloj sigue corriendo pasados los 45 minutos y se pone en rojo; el repaso indica el tiempo usado, pero el tiempo no cambia la puntuación. Una entrevista no cuenta como envío, así que nunca cambia tu mejor puntuación ni si el problema está resuelto. Cada problema en el que terminas una entrevista cuenta para la insignia de Entrevistas.

### Volver a resolverlo

Un problema que resuelves vuelve para resolverlo otra vez a los 3 días, luego a la semana, a las tres semanas, a los dos meses y al medio año. La tarjeta **Toca volver a resolver** de Inicio y la lista **Repasos** de Progreso › Resumen muestran lo pendiente, cuánto retraso lleva y qué vuelve después. Cada problema pendiente ofrece **Desde cero** (un lienzo vacío) y **Giro: …** (uno de sus giros, empezando desde tu propio diseño). Cuenta un envío Aceptado el día que toca o después, en el problema o en cualquiera de sus giros; uno anterior es práctica y no mueve el calendario. Tras el quinto repaso, el problema se retira.

## Cómo se califica

El juez es determinista: el mismo diseño obtiene siempre el mismo veredicto y la misma puntuación, en cualquier equipo. Cada prueba usa su propia semilla fija, así que ninguna ejecución tiene buena o mala suerte.

Antes de ejecutar ninguna prueba, se revisa el diseño: las reglas de conexión, que cada tipo de petición tenga un camino y que estén los componentes que exige el problema. Si falta algo, el resultado completo es **Diseño no válido**, con los motivos, y la puntuación es 0.

Después, cada prueba recibe un veredicto. Gana el primero que se cumpla:

1. **Diseño no válido**: el diseño incumple una regla.
2. **Solicitudes perdidas**: fallaron demasiadas peticiones o se perdieron mensajes.
3. **SLO incumplido**: latencia p95 por encima del objetivo, disponibilidad por debajo del objetivo o demasiadas lecturas obsoletas.
4. **Sobre presupuesto**: el coste mensual (medido en la primera prueba) supera el presupuesto.
5. **Aceptado**: todo se ha sostenido.

El problema queda resuelto cuando todas las pruebas son **Aceptado**.

La puntuación es sobre 100:

| Parte | Puntos | Cómo se gana |
| --- | --- | --- |
| Corrección | 70 | En proporción a las pruebas aceptadas: 3 de 4 dan 52. |
| Coste | 20 | Todos los puntos si no cuestas más que la referencia; menos cuanto más la superes. Se multiplica por la parte de pruebas aceptadas. |
| Margen de latencia | 10 | Cuánto quedan tus pruebas aceptadas por debajo del objetivo de p95. Con la mitad del objetivo o menos, los 10. |

Un diseño que no supera ninguna prueba no gana puntos de coste ni de latencia, así que un diseño barato y roto no puntúa.

Las **pruebas ocultas** reproducen lo que sale mal en producción: un pico, un nodo que se cae, una clave muy solicitada. Los Resultados muestran su nombre, su veredicto y sus métricas, nunca su tráfico ni su calendario de fallos.

## El Sandbox

El **Sandbox** es un lienzo libre, sin problema asociado. Tiene tres zonas: la **Biblioteca** a la izquierda, el lienzo en el centro y el panel lateral a la derecha, con las pestañas **Inspeccionar** y **Métricas** (y **Enunciado** cuando resuelves un problema).

### Añadir componentes

La **Biblioteca** agrupa las piezas en **Clientes y borde**, **Cómputo**, **Datos**, **Asíncrono** y **Operaciones**, seguidos de **Zonas y notas**. Los botones de arriba muestran un grupo cada vez, y **Buscar una pieza** filtra la lista. **«** pliega la Biblioteca en una franja estrecha de iconos y **»** la vuelve a abrir.

- Arrastra una pieza al lienzo, o haz clic en ella (o selecciónala con el teclado y pulsa **Intro**) para añadirla en el centro de la vista.
- Si un componente existe en varios productos, un selector pregunta «¿Qué Caché?» (por ejemplo **Redis** o **Memcached**). Puedes cambiar el producto más tarde en el inspector.
- Cada elemento tiene un botón **Acerca de** con una descripción breve, sus variantes, a qué prestar atención y **Abrir en la guía**.
- Un lienzo vacío dice **Empieza por algo** y ofrece tres diseños pequeños para empezar: **Cliente + servidor**, **App web + base de datos** y **Cola + workers**. Cada uno se añade al lienzo y se edita como cualquier otro.
- Todo esto funciona en 2D y en Iso.

### Conexiones

Señala una pieza y arrastra desde el punto de su borde hasta otra pieza para conectarlas. La app comprueba las reglas de conexión mientras arrastras y explica por qué rechaza una conexión, por ejemplo:

- «Un cliente no puede llegar directamente a un almacén de datos. Pon un servicio en medio.»
- «Los mensajes salen de una cola o un stream solo a través de un servicio consumidor.»
- «Los almacenes de datos responden consultas; no inician llamadas.»

Cuando dos tarjetas se pueden unir de más de una forma, el selector **Conectar con** pide el protocolo: **HTTP**, **gRPC**, **WebSocket**, **Consulta**, **Publicar**, **Consumir** o **Replicar**.

Con el teclado: selecciona una tarjeta y pulsa **C**. Elige el destino con las flechas o con **Tab** y pulsa **Intro**. **Esc** cancela.

### El inspector

Selecciona una pieza, una conexión o una zona para editarla en la pestaña **Inspeccionar**. En una pieza puedes cambiar la **Etiqueta**, el **Producto**, cuántas **Copias** hay y sus **Propiedades**: tiempo de servicio, réplicas de lectura, TTL, memoria, etc., según el tipo.

Algunas propiedades llevan una marca:

- **citado**: un valor por defecto calibrado, tomado de una fuente citada.
- **aproximado**: un valor por defecto calibrado, una cifra prudente cuya fuente aún se está confirmando.

Los valores sin marca son decisiones de diseño que tomas tú. Una propiedad que has cambiado muestra un botón para volver a su valor por defecto. **Leer más** abre la entrada de la Guía de la pieza y **Quitar** la saca del diseño.

Sin nada seleccionado, el inspector muestra el **Nombre del diseño** y el recuento de componentes, conexiones, zonas y notas.

### Zonas y notas

- Los marcos **Región** y **Zona de disponibilidad** agrupan tarjetas. Las tarjetas dentro de una zona se mueven con ella, y una zona de disponibilidad puede ir dentro de una región.
- **Autoescalado** (en el grupo Cómputo) añade un marco **Grupo de autoescalado**. Las tarjetas de cómputo que hay dentro escalan entre las **Instancias mínimas** y las **Instancias máximas**, y añaden instancias cuando la utilización se mantiene por encima de la **Utilización objetivo**. La **Política de escalado** se ajusta en el inspector.
- **Nota adhesiva**: haz doble clic para escribir.

### Edición

- **Deshacer** (Ctrl+Z) y **Rehacer** (Ctrl+Y o Ctrl+Mayús+Z) están en la barra de herramientas.
- **Supr** o **Retroceso** borran la selección.
- **Ajustar a la cuadrícula** coloca las tarjetas en una cuadrícula de 8 px. Mantén **Alt** al arrastrar para colocar una tarjeta libremente. También puedes cambiar el ajuste en Ajustes.
- Los botones de zoom y **Ajustar el diseño** están en una esquina del lienzo. En 2D también hay un minimapa.
- **Nuevo diseño**, **Abrir diseño**, **Importar docker-compose…**, **Guardar como…** y **Ajustar a la cuadrícula** están en el menú **⋯** de la barra de herramientas. **Deshacer**, **Rehacer**, **Guardar** y **Exportar** tienen su propio botón.

### Iso y 2D

Los botones **Iso** y **2D** del lienzo giran la imagen. Es el mismo diseño y puedes editarlo en las dos vistas:

- **2D** lo muestra desde arriba, con el minimapa. Aquí se seleccionan varias piezas arrastrando un recuadro, se cambia el tamaño de las zonas y se escriben las notas.
- **Iso** lo muestra de lado. Aquí también puedes añadir, mover, conectar y quitar piezas. Arrastra el suelo para mover la vista y usa la rueda del ratón para hacer zoom.

**Los sistemas se abren en** (Ajustes › Apariencia) elige la vista con la que se abre un diseño: **2D**, **Iso** o **La última usada**.

### Cómo leer la imagen

- **Una bola naranja** es una petición. **Un anillo azul** es su respuesta. **Una cruz roja** es una petición que ha fallado. **Una cápsula verde** es un mensaje: nadie lo espera. **Un cuadrado violeta** es una copia de datos. La leyenda bajo la imagen nombra los que hay en este diseño.
- **La barra bajo una pieza** dice lo ocupada que está. A partir del 85 %, las peticiones empiezan a esperar, y la pieza se pone roja cuando está sobrecargada.
- **Una pieza gris y oscura con la marca «no funciona»** está muerta: nada pasa por ella.
- **Una pila** son varias copias de la misma pieza. A partir de cinco, un número dice cuántas son.
- El trabajo que espera en una cola hace fila sobre ella.

Mientras no hay ninguna ejecución, unas pocas bolas muestran hacia dónde van las peticiones. Solo una ejecución, o la comprobación de abajo, muestra la carga.

### Comprobar mientras editas

En el Sandbox y en los problemas, la app prueba un día normal alrededor de un segundo después de cada cambio y muestra lo ocupada que está cada pieza. Bajo el lienzo dice **qué falla primero**, por ejemplo «Si Base de datos SQL se cae, nada toma su lugar», y puede ofrecer un arreglo, como **Añadir una réplica**. **Deshacer** revierte el arreglo y la cruz oculta el consejo.

No dice nada en una entrevista, en un reto de coste que aún no has superado ni en una tarea de clase, donde un consejo revelaría algo. **Comprobar mientras editas**, en Ajustes › Lienzo, lo desactiva.

## Ejecuciones en vivo

Una ejecución en vivo anima cada petición a través de tu diseño, en tiempo simulado.

**Iniciar una ejecución.** En el Sandbox, elige el **Tráfico** (**Tráfico normal**, **Pico ×4** o **Matar un nodo a los 20 s**) y pulsa **Ejecutar**. En un problema, elige una prueba. Cuando termina, **Ejecutar de nuevo** la inicia otra vez. Una ejecución del Sandbox dura 60 segundos salvo que cambies la **Duración de la ejecución** en Ajustes › Simulación; las pruebas de los problemas mantienen su propia duración.

**El panel bajo el lienzo** dice en una línea cómo va la ejecución («PostgreSQL está cerca de su límite»), dibuja la latencia segundo a segundo con el límite del problema y tiene **Pausar** y **Continuar**, el reloj simulado («12.0 s de 60 s»), una barra para desplazarte y la **Velocidad** (de 0,25× a 8×). Las marcas de la barra señalan fallos, con una descripción como «Una pieza se cae a los 20 s». Al arrastrar la barra saltas a ese momento y la ejecución se pausa ahí; como la ejecución es determinista, ves exactamente lo que pasó.

**¿Y si…?** Durante una ejecución, los botones sobre el lienzo la rompen a propósito. Actúan sobre la pieza que selecciones, o sobre una que elige la app:

- **(pieza) se cae**
- **(pieza) va despacio**: 200 ms más por petición, durante 10 s
- **(pieza) se vacía**, para una Caché o una CDN
- **Triple de tráfico**, durante 10 s

**Detener** termina la ejecución. Si editas el diseño durante una ejecución, la app empieza una nueva ejecución del diseño editado con la misma semilla y el mismo tráfico.

**La pestaña Métricas** muestra las **Metas** (cada cifra frente al objetivo del problema), lo que ocurre **Ahora mismo** (**La más lenta de cada 20**, que es la latencia p95, **Peticiones fallidas**, **Peticiones por segundo** y **Coste al mes**), **Qué está pasando**, en palabras, y las **Piezas más ocupadas**. Algunos diseños muestran también la **Latencia p99**, la **Disponibilidad**, las **Lecturas obsoletas** o los **Reintentos**. Con mucho tráfico, el simulador sigue solo una parte de las peticiones y escala los recuentos; la pestaña lo indica cuando ocurre.

**Buscar el punto de ruptura** sube el tráfico en ejecuciones de 20 segundos hasta que el diseño se rompe, es decir, p95 por encima de 200 ms o más de un 1 % de errores. Indica cuánto aguanta («Aguanta unas 9600 solicitudes/s (2.4× el tráfico de los clientes)») y qué tarjeta cede primero. Si cambias el diseño después, vuelve a buscarlo.

**Vista de secuencia.** **Secuencia** (en los controles de ejecución, y en un paso de ejemplo que reproduce una ejecución) muestra el camino de una petición por el diseño: las piezas una junto a otra, la petición que va en naranja, la respuesta que vuelve como puntos azules, los mensajes en verde y una barra gruesa con el tiempo que necesitó cada pieza. Repite la ejecución elegida (el tráfico del Sandbox o la prueba de un problema) y muestra la primera petición de cada tipo que tuvo éxito, con tiempos medios de toda la ejecución. Elige un **Tipo de petición** cuando hay varios. Los mismos pasos se enumeran en palabras.

## Archivos y exportación

Los diseños se guardan como archivos `.kbarch`. Las acciones de archivo están en la barra de herramientas (o en su menú **⋯**), en la paleta de comandos y en el teclado:

- **Nuevo diseño** (Ctrl+N), **Abrir diseño** (Ctrl+O), **Guardar** (Ctrl+S), **Guardar como…** (Ctrl+Mayús+S).
- El nombre del archivo aparece bajo el nombre del diseño; un punto indica cambios sin guardar.
- Si cierras la ventana o abres otro diseño con cambios sin guardar, la app pregunta **¿Guardar los cambios?** con **Guardar**, **No guardar** y **Cancelar**.

**Importar docker-compose…** (barra de herramientas o paleta de comandos) convierte un `docker-compose.yml` en un diseño nuevo sin guardar:

- Los servicios se convierten en tarjetas según su imagen: PostgreSQL, MySQL/MariaDB, Redis/Valkey, Memcached, NGINX, HAProxy, Kafka/Redpanda, RabbitMQ, Elasticsearch, OpenSearch, MongoDB y Cassandra/Scylla. Cualquier otra cosa se convierte en un App Server, y el resumen dice cuáles se han supuesto.
- `deploy.replicas` fija las instancias de la tarjeta (como mucho 64; un número mayor se recorta y se indica).
- `depends_on` y `links` se convierten en conexiones, con un protocolo que permitan las reglas de conexión. Una dependencia que las reglas no permiten, o una hacia un servicio que no está en el archivo, se lista en vez de dibujarse.
- Se rechazan los archivos de más de 1 MB, con más de 200 servicios o con YAML hecho para crecer sin límite (demasiados alias o niveles).

El menú **Exportar** de la barra de herramientas convierte el diseño en:

- **Documento de diseño (Markdown)…** y **Documento de diseño (PDF)…**: el diseño como un documento para guardar o compartir: los diagramas 2D e isométrico, los requisitos y objetivos, lo que midió en cada prueba (con el gráfico de coste frente a latencia), lo que cuesta cada tarjeta, los compromisos y los riesgos abiertos (pruebas fallidas, tarjetas por encima del 80 % de ocupación, puntos únicos de fallo). En Markdown, las imágenes se guardan como archivos SVG junto al documento.
- **Copiar como Mermaid** y **Guardar como Mermaid…**: un diagrama Mermaid que puedes pegar en documentos Markdown.
- **Copiar enlace para compartir**: un enlace que contiene el diseño entero (ver más abajo).
- **Guardar como imagen PNG…**: el diseño tal como lo ves, con la vista y el tema que hay en pantalla. **Guardar como imagen SVG…**: un dibujo de líneas que se ve nítido a cualquier tamaño.
- **Guardar animación (WebM)…**: un vídeo de la ejecución, con las peticiones en movimiento, la carga de cada tarjeta y
  una línea con el tiempo, el p95, el rendimiento y los errores. Elige un inicio y una duración (hasta 60 s); se graba en
  tiempo real, así que mantén la ventana abierta. Usa la vista que hay en pantalla y muestra el tráfico del Sandbox, o la
  prueba que esté reproduciendo Ejecutar.
- En **Resultados**, una prueba fallida que estás viendo tiene **Exportar repetición**: el mismo vídeo de la parte que
  reproduce, también en pruebas ocultas (nunca se muestra nada antes de donde empieza la repetición).

**Enlaces para compartir y el visor web.** **Copiar enlace para compartir** copia un enlace al portapapeles. El diseño va comprimido dentro del propio enlace, después del `#`, así que nunca se sube a ningún sitio. Un diseño demasiado grande para un enlace se rechaza con «Este diseño es demasiado grande para un enlace. Comparte el archivo .kbarch.». El enlace se abre en el visor web de KataBox Arch, una página de solo lectura que muestra el diseño en 2D o en Iso y lo ejecuta con los tráficos predefinidos del Sandbox, con el mismo simulador dentro del navegador. También tiene **Descargar .kbarch** y una galería con los diseños de los ejemplos. El visor abre diseños de hasta 150 tarjetas. Los enlaces funcionan cuando el sitio del visor está publicado; hasta entonces no llevan a ninguna parte, y la forma de pasar un diseño es compartir el archivo `.kbarch`.

**Editar en el visor web.** La vista **Editar** del visor tiene la biblioteca, el lienzo y el inspector, como el Sandbox, con Deshacer y Rehacer. No se guarda nada: el diseño editado vive en la página hasta que pulsas **Copiar enlace para compartir** (un enlace nuevo, que también aparece en la barra de direcciones) o **Descargar .kbarch**. Ejecutar reproduce el diseño editado.

**Soltar para abrir.** Suelta un archivo `.kbarch` en cualquier parte de la ventana para abrirlo. Se abre como diseño sin guardar (Guardar pregunta dónde) y antes pregunta si el diseño actual tiene cambios sin guardar. Otros archivos se rechazan.

**Enlaces que abren la app.** `katabox-arch://problem/url-shortener` abre ese problema y `katabox-arch://lesson/hello-traffic` ese ejemplo, desde un navegador, un documento o un chat. Los instaladores registran estos enlaces para tu usuario de Windows y los quitan al desinstalar. Si la app ya está abierta, el enlace se abre en ella. Cualquier otro enlace se ignora.

## Aprender: la Guía, los patrones y el glosario

### La Guía de componentes

La **Guía** tiene una entrada para cada uno de los 42 tipos de componente, con un recuento de cuántas has leído. **Empieza por estas seis** muestra las piezas que casi todo diseño usa, en un solo sistema. Busca con palabras como «caché», «fan-out» o «replicación». **Las piezas en acción** muestra cómo se comportan doce piezas: un balanceador de carga que rodea un servidor caído, una cola cuya fila crece, etc.

Una entrada cubre **Qué hace**, **Úsalo cuando**, **Evítalo cuando**, **En el simulador** (las cifras que usa el simulador para cada producto; con más de tres productos, una fila por cifra, y una cifra que comparten todos se muestra una vez), **Lo que no se simula**, **Errores comunes**, **Compromisos**, **Los productos comparados** (un ✓ o un ✕ marca las filas de sí o no), **Practícalo** (problemas que lo usan, con sus piezas), **Funciona con**, un **Consejo para la entrevista** y **Fuentes**. **Marcar como leído** registra la entrada como leída.

Cada entrada se abre con una **tarjeta de concepto**: una lección breve sobre esa pieza, al principio de la página. Los botones sobre la imagen son sus pasos, y **Pruébalo tú** copia el diseño del paso al Sandbox. Después vienen **Qué puedes ajustar** y **¿Qué producto?**, un producto cada vez o **Uno junto a otro**.

Cada entrada termina con una **Comprobación rápida** de tres preguntas. Una pregunta fallada vuelve para repasarla (ver Repaso).

**Lecciones sobre esto** lista las lecciones que usan la pieza.

**Relacionado en KataBox**, en las entradas, los patrones y los problemas, lista temas y problemas de KataBox; pulsa uno para abrirlo en KataBox (ver El enunciado).

También llegas a la Guía desde el lienzo: **Abrir en la guía** en el panel Acerca de de la Biblioteca y **Leer más** en el inspector.

**Imprimir** (en la Guía, en cada entrada y patrón, y en cada itinerario) guarda una copia en papel: **Guardar como PDF…** (Windows) o **Guardar página lista para imprimir…** (en todas partes; ábrela en un navegador para imprimirla). La Guía entera se imprime con una entrada por página y luego el glosario; un patrón incluye la imagen de su plantilla; un itinerario lista lo que cubre, con sus entradas de la Guía y sus patrones. Si no se puede crear un PDF, la app ofrece el HTML en su lugar.

### Patrones

Los **Patrones** son formas probadas para problemas habituales: Contrapresión, Cache-aside, Circuit breaker, CQRS, Fan-out, Outbox transaccional, Limitación de tasa, Réplicas de lectura, Saga y Sharding. Cada uno explica **El problema** y **Cómo funciona**, muestra **La plantilla** y termina con una comprobación rápida. **Insertar en el Sandbox** añade las tarjetas de la plantilla al diseño que estás editando, en el centro de la vista; un solo deshacer las quita.

### Guías de decisión

En **¿Cuál necesito?**, en la página de la Guía, hay doce recorridos breves de preguntas: ¿Caché o CDN?, ¿Balanceador de carga o API Gateway?, ¿Monolito o servicios?, ¿Sondeo o conexión abierta?, ¿Fan-out al escribir o al leer?, ¿Cola, stream o pub/sub?, ¿Réplicas o particiones?, ¿Servidores o funciones?, ¿SQL o NoSQL?, ¿Consistencia fuerte o eventual?, ¿Síncrono o asíncrono? y ¿Modelo propio o alojado? Respondes una pregunta cada vez y la guía termina en el componente que debes usar (**Usa**), con un enlace a su entrada de la Guía y los **Problemas que lo usan**. **Empezar de nuevo** la reinicia.

### Glosario

El **Glosario** define los términos que usa la app, como p95, y se puede buscar. En los enunciados, las pistas, las soluciones comentadas, las entradas de la Guía, los patrones y los textos de los ejemplos, el primer uso de cada término del glosario aparece subrayado con puntos: pasa el ratón por encima (o llega a él con el teclado) para ver la definición, o haz clic para abrir el Glosario en ese término.

## Lecciones

**Aprender › Lecciones** tiene 80 lecciones cortas en 13 módulos, desde una sola petición hasta un sistema en tres regiones. Abre un módulo para ver sus lecciones como tarjetas, cada una con un pequeño dibujo vivo y hasta dónde llegaste. Léelas en el orden que quieras.

- **El dibujo cambia con cada paso.** Pulsa el botón que dice cuál es el siguiente paso, o usa las flechas **izquierda** y **derecha**. **Espacio** pausa el dibujo. Señala una pieza para ver su nombre y púlsala para leer qué es y abrirla en la Guía. **Iso** y **2D** cambian la vista.
- **Algunos pasos preguntan primero.** Elige una respuesta (o pulsa **1**, **2** o **3**) y después viene la explicación.
- **Los números** de arriba los midió el simulador. **Abrir en el Sandbox** abre el diseño del que salen, con su tráfico, como un diseño nuevo sin guardar.
- **Resumen** tiene la lección entera en una página: cada paso en una línea, los números y para qué sirve. **Preguntas** hace unas pocas preguntas. La que falles vuelve mañana en **Repaso**.
- **El dibujo en palabras** dice con texto lo que muestra el dibujo.

Una lección recuerda por qué paso ibas. Las lecciones y la práctica nunca cambian una puntuación, una racha ni lo que cuenta como resuelto.

### La práctica de las lecciones

- **Arregla el incidente:** un sistema tiene problemas. Prueba un cambio y el dibujo muestra lo que hace, también cuando no ayuda.
- **Encuentra el punto débil:** todo parece sano y una pieza no lo está. Señálala en el dibujo y elige qué cambiar.
- **Completa el diseño:** hay un hueco. Elige la pieza que va ahí.
- **Repaso rápido:** ocho preguntas sobre un módulo, cada vez en otro orden.

### Haz crecer un sistema

Dieciséis sistemas completos, como un acortador de enlaces, un chat o una web de hoteles, en cinco tamaños. Mueve el control, o pulsa el botón, y las piezas llegan, se mueven o se van. El texto dice por qué, y qué puede esperar. **Abrir en el Sandbox** te da el diseño de ese tamaño.

## Practicar: ejemplos, ejercicios e itinerarios

### Ejemplos

**Ejemplos** reúne 37 recorridos animados: historias breves que montan un diseño paso a paso. Tratan cachés, colas, claves muy solicitadas, reintentos, conmutación por error, pagos idempotentes, límites de tasa, búsqueda, fan-out, servir modelos y más. «Hola, tráfico» es el recorrido de bienvenida. Cada tarjeta de la lista muestra el primer diseño del ejemplo, su número de pasos, un resumen y la marca **Visto** cuando lo has reproducido hasta el final.

Para acotar la lista, elige **Todos** o un itinerario (cada chip muestra cuántos ejemplos tiene), escribe en **Buscar ejemplos…** o marca **Sin ver**. Los filtros se guardan en la dirección de la página, así que al volver a ella se mantienen.

En un ejemplo:

- Cada paso carga un diseño, se centra en las tarjetas que importan, atenúa el resto y puede reproducir tráfico en vivo. Un texto explica el paso; los términos del glosario aparecen subrayados (ver Glosario).
- Las tarjetas de arriba muestran la cifra de la que trata el paso, como la latencia p95, la tasa de errores o el coste al mes, con el valor antes del cambio y el objetivo, y la pieza más ocupada («Con más carga: PostgreSQL»).
- **Anterior**, el botón de paso siguiente (dice cuál es el siguiente paso; en el último dice **Fin**), los puntos de los pasos y las flechas **izquierda** y **derecha** del teclado te mueven entre pasos. **Repetir el paso** vuelve a reproducir el paso actual.
- Los botones **Iso** y **2D** cambian la vista.
- **Pruébalo tú** copia el diseño del paso actual al Sandbox como «<título> (mi copia)».
- **Ponte a prueba**, junto al título del ejemplo, abre **Comprueba lo aprendido**: dos preguntas sobre el ejemplo. El botón se resalta cuando llegas al último paso. Una pregunta fallada vuelve para repasarla (ver Repaso).

Un ejemplo cuenta como hecho cuando lo has reproducido hasta su último paso. Los ejemplos hechos cuentan en los itinerarios y para la insignia de Ejemplos.

### Chuleta de números

Velocidades y tamaños aproximados para estimar: memoria, almacenamiento y bases de datos, red, servidores, tamaños, tiempo y tráfico. Son órdenes de magnitud, no benchmarks. Las cifras marcadas como del propio simulador son las que usa el simulador, así que tus estimaciones y sus ejecuciones coinciden.

### Tarjetas de cifras

El Inicio muestra un mazo diario de tarjetas de la chuleta: «¿cuánto es, más o menos…?» con cuatro respuestas. Una tarjeta que fallas vuelve antes, por la misma cola de repaso que las preguntas. Cada tarjeta enlaza a los ejercicios de estimación que usan su cifra.

### Kata diaria

Cada día trae un problema, un giro de otro problema y un ejercicio de estimación, los mismos para todos el mismo día. Abre **Kata diaria** desde Inicio o la paleta de comandos. Una parte se completa con un envío Aceptado ese día (problema o giro) o con una estimación dentro de su margen; cuando las tres están hechas, el día cuenta para tu **racha**.

**Poner el reloj** cronometra la kata entera (el objetivo es 60 minutos). El reloj sigue corriendo mientras resuelves y se ve como una etiqueta en la esquina de cada página; cuando la kata está hecha se guarda su tiempo y la página muestra tu mejor marca. El reloj dura hasta que cierras la app.

### Ejercicios de estimación

Práctica de cálculo rápido para cada problema. Abre **Ejercicios de estimación** desde la paleta de comandos o desde la tarjeta **Cálculo rápido** de Inicio. Elige un **Problema** (o pulsa **Ejercicio al azar**) y calcula la cifra.

- Escríbela en la casilla de respuesta o arrastra el control deslizante que hay al lado. El control usa una escala logarítmica, de 0,1 a un billón, así que cada tramo vale diez veces el anterior; rellena la casilla con una cifra redonda.
- Pulsa **Comprobar**. Cualquier valor dentro de la banda del ejercicio cuenta como hecho. Si no, la app te dice si te has pasado o te has quedado corto pero en el orden de magnitud correcto, o si estás a más de diez veces.
- El resultado muestra **La respuesta:**, cómo se compara tu estimación («Tu estimación fue ×2,3 la respuesta.» o «1/4») y una barra de 1/100 a ×100, con **exacto** en el centro, que marca dónde ha caído tu estimación.
- Una solución resuelta muestra una forma de llegar, paso a paso: **Siguiente paso (2 de 5)** muestra el siguiente y **Mostrar todos los pasos** los muestra todos.
- **Otra vez** limpia el ejercicio.
- **Con reloj: 90 s cada una** da a cada ejercicio una cuenta atrás. Al llegar a cero el ejercicio se cierra sin respuesta (no se guarda ni se muestra ninguna); **Otra vez** empieza un reloj nuevo.

La página cuenta los ejercicios que has hecho, igual que Inicio y Progreso. Los mismos ejercicios aparecen en la sección **Estima primero** de cada problema. Nunca cuentan para tu puntuación.

### Encuentra el fallo

Trece diseños que parecen correctos y aguantan un día normal, pero cada uno tiene un fallo que una prueba deja al descubierto. En diez de ellos abres el editor, ejecutas el diseño, encuentras el fallo, lo corriges y lo envías hasta que pase todas las pruebas.

Tres empiezan con **¿Cuál es?**: hay una pieza del diseño que no se puede perder. Elígela en el dibujo o en la lista, y la app la apaga y muestra cuánto falla. Cuando la encuentres, repárala con el botón o tú mismo en el editor. **Empezar de nuevo** olvida lo que elegiste.

Una vez corregido un ejercicio, la explicación y la solución de referencia aparecen en el enunciado.

### Itinerarios

Los **Itinerarios** son ocho recorridos ordenados: Fundamentos, Sistemas asíncronos, Datos a escala, Fiabilidad, Tiempo real, Respuesta a incidentes, Sistemas de IA e Ingeniería de datos. Cada uno mezcla ejemplos, entradas de la Guía, tarjetas de concepto, patrones, problemas, repeticiones de caídas, ejercicios de estimación y de Encuentra el fallo, y cuestionarios. El progreso sale de lo que ya has hecho en cualquier parte de la app. Pulsa **Seguir este itinerario** y Inicio y Aprender mostrarán su siguiente paso.

## Modo historia

**De 100 usuarios a 100 millones** hace crecer un acortador de enlaces a lo largo de ocho capítulos: un fin de semana de lanzamiento, el primer artículo, los enlaces calientes, un millón de usuarios, una región perdida, clientes europeos, una semana viral y cien millones de usuarios. La página **Historia** (en Aprender) muestra un capítulo cada vez con su sistema; **Arrastra para que crezca** te mueve por los capítulos. Un capítulo al que aún no has llegado muestra un dibujo de su tamaño, con el aviso de que no es una solución.

- Un capítulo se abre cuando resuelves el anterior y empieza desde tu propio diseño de ese capítulo: lo que construiste sigue contigo, puntos débiles incluidos.
- Antes de cada capítulo hay un ejemplo corto, y después, un día de juego.
- Cada capítulo prueba su propio cambio (más tráfico, una región perdida, una norma nueva), con su propio presupuesto.

## Días de juego

Un día de juego te pone de guardia. Elige un simulacro en la página **Días de juego** (en Aprender), lee el briefing y empieza la guardia.

- Algo falla en un momento que no conoces. **El sistema que cuidas** lo muestra mientras ocurre; el panel dibuja la tasa de errores, el p95 y las peticiones mientras corre el reloj, con la pieza más ocupada de cada tipo; las **Alertas** saltan cuando una métrica cruza su línea.
- El **runbook** dice qué mirar y qué hace cada acción. Las **Mitigaciones** son las acciones disponibles: revertir, reiniciar, conmutar, pasar a una alternativa, añadir instancias, descartar tráfico. Algunas no ayudan.
- Pausa cuando quieras y avanza de 1× a 8×. Una acción tiene efecto desde el segundo en que la tomas.
- Al final recibes una puntuación sobre 100 (tiempo hasta actuar 25, tiempo hasta recuperarse 35, peticiones fallidas o rechazadas 30, coste 10) y una línea de tiempo: cuándo empezó el incidente, las alertas, tus acciones y la recuperación. Las partidas anteriores se repiten de forma exacta.

## Repaso

Cada entrada de la Guía y cada patrón terminan con tres preguntas de cuestionario, cada ejemplo tiene una comprobación de dos preguntas y cada lección tiene sus propias preguntas. Una pregunta que aciertas a la primera no vuelve nunca. Una pregunta que fallas entra en una pequeña cola de repaso:

- Toca repasarla al día siguiente.
- Cada vez que la aciertas en un repaso, vuelve más tarde: al cabo de 1, luego 3, luego 7 y luego 21 días. Si la aciertas de nuevo tras los 21 días, sale de la cola.
- Si la fallas en un repaso, vuelve a empezar y toca al día siguiente.

Cuando hay preguntas pendientes, Inicio y Aprender muestran **Para repasar**. Ábrelo y responde las preguntas una a una con **Siguiente pregunta** y **Terminar**. Primero salen las que más has fallado. Un día sin nada pendiente, la página dice «Nada que repasar hoy».

## Progreso

La página **Progreso** tiene tres pestañas. La pestaña elegida se guarda en la dirección de la página.

**Resumen**, para los problemas incluidos:

- **Tu ciudad**: cada problema tiene una parcela, y al resolverlo se levanta un edificio. Los problemas más difíciles dan edificios más altos; los naranjas toca repetirlos. Señala uno para ver su nombre y púlsalo para abrir el problema. **Lo mismo en una lista** lo dice todo en palabras.
- **Grupos de problemas**: cuántos has resuelto en cada bloque y de cada dificultad.
- **Retos de coste**: una moneda por cada reto superado, sobre el total; tu racha; y cuántos ejercicios de estimación has hecho («12 de 416 estimaciones hechas»).
- **Etiquetas más fuertes y más débiles**: los temas en los que has resuelto la mayor y la menor parte de los problemas (solo temas con al menos tres problemas).
- **Lecciones y práctica**: cuántas lecciones, tareas y sistemas que crecen has terminado. No levantan edificios.

**Insignias**: ver más abajo.

**Historial**: tus envíos más recientes (cada uno con su veredicto, su puntuación y su hora), las lecciones que has terminado, los ejemplos que has reproducido hasta el final y los problemas en los que has hecho una entrevista, de más reciente a más antiguo. Cada uno enlaza con su problema, lección, ejemplo o entrevista.

Las demás páginas también llevan su propio recuento: la Guía y los Patrones cuentan las páginas leídas, y los Itinerarios, Encuentra el fallo y las Repeticiones de caídas cuentan lo que has hecho.

### Insignias

Las insignias se calculan en este ordenador a partir de tu progreso cada vez que abres la página. No se guarda nada para ellas y no se envía nada a ningún sitio. Cada insignia tiene tres niveles: **Primer paso**, **A mitad** y **Completo**. Una insignia que aún no tienes muestra cuánto llevas («3 / 19»); las conseguidas aparecen primero.

| Insignia | Primer paso | A mitad | Completo |
| --- | --- | --- | --- |
| **Área Básico**, **Área Sistemas de IA**, **Área Ingeniería de datos** | 1 problema resuelto | la mitad del bloque | el bloque entero |
| **Retos de coste** | 1 reto superado | la mitad | todos |
| **Repeticiones de incidentes** | 1 repetición arreglada | la mitad | todas |
| **Ejemplos** | 1 ejemplo reproducido hasta el final | la mitad | todos |
| **Estimación** | 10 ejercicios hechos | la mitad | todos |
| **Entrevistas** | 1 problema entrevistado | 5 problemas | 20 problemas |
| **Modo estricto** | 1 problema superado | la mitad | todos |

Los problemas de los paquetes no cuentan para las insignias.

## Revisión con IA (opcional)

La revisión con IA está desactivada hasta que la actives. Cuando está activa, un modelo de IA opina sobre tu diseño: qué es débil y por qué, qué preguntar después y cómo recorre una petición el sistema. También puede entrevistarte. Usa el proveedor que elijas, con tu propia clave o con un modelo en tu equipo, y solo envía algo cuando pulsas un botón. **Nunca cambia una puntuación**: la nota sigue siendo cosa del juez determinista, y cada panel de IA lo dice.

### Configurarla

Abre **Ajustes › IA** y elige un **Proveedor**.

**Anthropic** (modelos Claude, de pago por uso):

1. Crea una clave de API en console.anthropic.com. El uso de la API de Anthropic es de prepago y lo factura Anthropic, aparte de cualquier suscripción a Claude.
2. En Ajustes › IA elige **Anthropic** y un **Modelo**: Sonnet 5.5 (equilibrado, el predeterminado), Haiku 5.5 (el más barato), Opus 5.5 (el más profundo) o un **Id de modelo propio**.
3. Pulsa **Guardar clave**, pega la clave y pulsa **Guardar**. La clave va directa al llavero del sistema (el Administrador de credenciales de Windows): la app no vuelve a mostrarla, no la escribe en su base de datos y solo la envía a Anthropic.
4. Pulsa **Probar la conexión**. Lista los modelos que tu clave puede usar, sin gastar tokens.

**Un modelo en tu equipo** (gratis; nada sale de tu equipo):

1. Instala [Ollama](https://ollama.com) (o LM Studio) y descarga un modelo, por ejemplo `ollama pull llama3.1`. Déjalo en marcha.
2. En Ajustes › IA elige **Compatible con OpenAI** y el servidor **Ollama (este equipo)**. La URL del servidor queda como `http://localhost:11434/v1`. No hace falta clave.
3. Pulsa **Probar la conexión** y elige un modelo en **Modelos del servidor**.

**Compatible con OpenAI** también sirve para LM Studio, OpenAI o cualquier servidor que hable la misma API (**URL propia**). La URL debe usar `https`, salvo en este equipo (`localhost`). Los modelos locales pequeños a veces no respetan el formato de respuesta; el panel lo indica y sugiere un modelo más capaz.

Elige **Desactivada** para volver a apagarla. Tu clave y tu historial se quedan hasta que los borres.

### Revisar mi diseño

**Revisar mi diseño** está en la barra de herramientas de un problema y del Sandbox, y en el diálogo de resultados tras un envío. En un problema revisa tu último envío (hasta que haya uno dice **Envía primero el diseño**); en el Sandbox, ejecuta antes el diseño (**Ejecuta primero el diseño**).

1. La primera vez, una **vista previa** muestra exactamente lo que se enviará (el cuerpo de la petición), a dónde va, el modelo, una estimación de los tokens y, con Anthropic, lo máximo que puede costar. **Enviar** lo envía; **Cancelar** no envía nada. **No volver a mostrar esta vista previa** la omite desde entonces en todas las funciones de IA (Ajustes › IA › **Volver a mostrar la vista previa** la recupera).
2. Mientras espera, puedes **Cancelar**.
3. La revisión trae un resumen, puntos fuertes, problemas por gravedad, cada uno con las tarjetas a las que se refiere (pulsa una etiqueta para encontrar la tarjeta en el lienzo) y a veces un enlace al error típico de la Guía, una **opinión de la IA** en cuatro áreas (escalabilidad, fiabilidad, coste, sencillez, de 1 a 5), compromisos y tres preguntas que haría un entrevistador. Cada pregunta abre un hilo corto (hasta seis turnos) donde puedes responder o preguntar.

Como la revisión de un problema lee el envío, puede nombrar las pruebas que fallaste; de las pruebas ocultas solo se envían el nombre y el veredicto. En el Sandbox se abre junto al lienzo y lee las cifras del panel de ejecución. La revisión se guarda: al reabrirla para el mismo diseño se muestra sin una petición nueva (**Revisar de nuevo** la pide otra vez). Si cambias el diseño, el panel avisa de que la revisión es de una versión anterior.

### Explicar mi diseño

**Explicar** (junto a Revisar) funciona sin ejecutar. Da una visión general, un recorrido por cada tipo de petición que avanzas con **Paso anterior** y **Paso siguiente** (cada paso marca sus tarjetas en el lienzo), qué pasa en el pico (marcado **Estimación (aún sin ejecución)** o **De la última ejecución**) y hasta tres cosas a revisar. **Ver en la vista de secuencia** abre la vista de secuencia en ese tipo de petición con los saltos del paso marcados.

### Entrevistador IA

Con la IA configurada, **Practícalo como una entrevista** pregunta cómo quieres practicar: la **Entrevista clásica** (descrita arriba, sin IA) o el **Entrevistador IA**. **Entrevista con IA al azar** elige un problema del Set 1 o 2.

1. La tarjeta de inicio explica cómo funciona y qué envía cada respuesta. **Empezar la entrevista con IA** y luego **Empezar**.
2. La entrevista ocurre en la página del problema. Una barra muestra las fases (Requisitos 5 min, Estimaciones 5, Diseño 20, A fondo 10, Cierre 5), el tiempo que queda, las preguntas (hasta 40), **Pausar**, **Enviar el diseño** y **Salir**. El chat está junto al lienzo; cuando el entrevistador señala una tarjeta, la tarjeta se marca.
3. Responde en el chat y construye el diseño mientras hablas. **Pausar** detiene el reloj (en pausa no se pueden enviar mensajes); las pausas constan en el informe.
4. Cuando el entrevistador termina, o se acaban el tiempo o las preguntas, pulsa **Enviar el diseño**. El juez lo puntúa igual que Enviar, y la IA escribe un informe. El resultado muestra **Juez (tu puntuación)** y **Entrevistador IA (opinión)** lado a lado: notas por fase, la opinión en cuatro áreas, puntos fuertes y qué practicar después, con enlaces a la Guía, lecciones o problemas.

Progreso › Historial lista tus entrevistas con IA; una sin terminar aparece **En curso** y se puede retomar.

### Qué cuesta y qué se envía

- **Se envía, solo cuando pulsas un botón:** el enunciado del problema, el diseño (tarjetas, ajustes, conexiones, zonas y notas; sin posiciones, nombres de archivo ni rutas) y, si los hay, los últimos resultados. En una entrevista, también la conversación hasta ese momento. Nunca tu clave en el cuerpo, tus otros problemas, tu historial ni nada de tu equipo.
- **A quién:** solo al proveedor que elegiste en Ajustes › IA. Con un modelo en tu equipo, nada sale de él.
- **Coste:** con Anthropic, la vista previa muestra lo máximo que puede costar una petición, y el panel muestra después los tokens y el coste. Ajustes › IA › **Tokens usados hasta ahora** los suma por modelo. Una revisión son unos miles de tokens; una entrevista con IA envía el diseño con cada respuesta, así que cuesta más.
- **Tus datos:** las revisiones, los hilos y las entrevistas con IA se guardan en tu equipo, viajan en las exportaciones de progreso y las copias de seguridad, y **Borrar el historial de IA** los elimina (la clave y el contador de tokens se quedan). Los archivos `.kbarch` y los enlaces para compartir nunca llevan datos de IA.

## Ajustes

La lista de la izquierda abre una sección cada vez: **Apariencia**, **Lienzo**, **Simulación**, **IA**, **Idioma**, **Paquetes de problemas**, **Datos** y **Acerca de**. **Buscar en ajustes…** encuentra un ajuste en cualquier sección: mientras escribes, solo se muestran las secciones y los ajustes que coinciden.

**Apariencia**

- **Tema**: **Papel** (claro), **Tinta** (oscuro), **Plano** (oscuro) o **Sistema**, que usa Papel o Tinta según tu sistema.
- **Contraste**: **Normal** o **Alto**. El alto contraste usa texto, bordes y anillos de foco más marcados.
- **Movimiento**: **Completo**, **Reducido** o **Desactivado**. Completo sigue el ajuste de movimiento reducido del sistema. Con los otros dos no se mueve nada: cada imagen se queda quieta y una ejecución escribe sus peticiones por segundo en las conexiones.
- **Los sistemas se abren en**: **2D**, **Iso** o **La última usada**.

**Lienzo**

- **Ajustar a la cuadrícula**: activado o no.
- **Etiquetas de conexión**: **Siempre**, **Al pasar el ratón** o **Nunca**.
- **Comprobar mientras editas**: consulta [Comprobar mientras editas](#comprobar-mientras-editas). Activado o no.
- **Carga en las tarjetas**: las barras y el porcentaje de ocupación, activado o no.
- **Densidad de paquetes**: **Pocos**, **Normal** o **Muchos** paquetes en movimiento.

**Simulación**

- **Tráfico por defecto**: el tráfico predefinido que usa el Sandbox al abrirse.
- **Duración de la ejecución**: **60 s**, **120 s** o **300 s**. Solo afecta a las ejecuciones del Sandbox; las pruebas de los problemas mantienen su duración.
- **Precios** (precios de lista de us-east-1) y **La misma semilla en cada ejecución** se muestran como información.

**Idioma**: **Idioma de la app**: English, Español o Português (Brasil). En inglés y en español está todo el contenido. En portugués de Brasil están traducidos la app, los problemas con sus pistas, soluciones comentadas y giros, los días de juego, la historia, los ejemplos, las tarjetas de concepto, las guías de decisión y el glosario; el resto (las lecciones y su práctica, las entradas de la Guía, los patrones, los cuestionarios, los ejercicios, las repeticiones de caídas y los itinerarios) aparece en inglés por ahora.

**Paquetes de problemas**: los paquetes instalados con **Desinstalar**, **Importar paquete…** y la casilla **Recomendar en Inicio problemas de los paquetes**.

**IA**: desactivada por defecto. El proveedor (Anthropic o compatible con OpenAI), el modelo, la clave de API en el llavero del sistema, **Probar la conexión**, los tiempos de espera, los tokens usados hasta ahora, **Volver a mostrar la vista previa** y **Borrar el historial de IA**; consulta [Revisión con IA](#revisión-con-ia-opcional).

**Datos**

- **Exportar progreso…** guarda tu progreso en un solo archivo (`.kbarch.json`): resultados y envíos de problemas, borradores, pistas, lecciones, preguntas y repasos, ejercicios de estimación, retos de coste y tus ajustes. Los archivos recientes y los paquetes instalados se quedan en este ordenador.
- **Importar progreso…** lee un archivo así y muestra lo que contiene y cuántos de sus registros ya tienes, antes de cambiar nada. **Importar** lo combina: en cada registro gana el más reciente y no se pierde nada de lo que has hecho (un problema resuelto sigue resuelto y la mejor puntuación solo sube). Un archivo que no es un archivo de progreso válido de KataBox Arch, o que pasa de 32 MB, se rechaza y no se importa nada.
- **Copias automáticas**: **Elegir carpeta…** elige una carpeta; después, al abrir o cerrar la app, si toca una copia (**Copia cada** 1 a 30 días), escribe allí el mismo archivo que Exportar, con el nombre `katabox-arch-backup-AAAAMMDD-HHMMSS.kbarch.json` (UTC). **Copias que se conservan** fija cuántas se quedan; las más antiguas se borran, y solo se borran archivos con exactamente ese nombre. La primera copia escribe también un README que lo explica. **Hacer copia ahora** escribe una al momento; **Desactivar** detiene las copias (los archivos se quedan). Si una copia falla, la sección dice por qué.

**Acerca de**: la versión, el contenido (problemas, lecciones, ejemplos y repeticiones de caídas), la carpeta de datos, la licencia y los **Avisos de terceros**, las direcciones de la documentación y de los cambios con botones **Copiar**, los atajos de teclado, **Copiar diagnóstico…** (muestra exactamente lo que copia: versiones y recuentos, sin diseños ni rutas) y la declaración de privacidad.

## Escribir tus propios problemas

Pulsa **Escribe el tuyo** en la página de Problemas (o abre **Tus problemas** desde la paleta de comandos), ponle nombre al problema y complétalo:

- **Enunciado:** el nombre, qué enseña, la dificultad, el enunciado, tres pistas y la solución comentada, en inglés y español.
- **Cifras:** el pico de peticiones por segundo, el objetivo de p95, la disponibilidad, el presupuesto y el límite de errores.
- **Tráfico:** tipos de petición con su proporción y su ruta: una lectura (a través de una caché si el diseño la tiene), una escritura, trabajo en cola, una descarga de archivo o una llamada a un modelo.
- **Pruebas:** tráfico normal, un pico, una tarjeta que cae, una tarjeta que se ralentiza o una región perdida. Las pruebas ocultas son donde debería fallar el diseño ingenuo.
- **Diseños:** el de referencia (debería pasar) y el ingenuo (el primer intento obvio, que debería fallar), tomados del lienzo o de un archivo guardado.

**Verificar** comprueba el problema como se comprueban los incluidos: la referencia debe pasar todas las pruebas en 20 semillas, el diseño ingenuo debe fallar una oculta en 20 semillas, y se ejecuta la búsqueda de la mitad del coste. Dice qué arreglar en frases sencillas. **Exportar** empaqueta los problemas que marques como un `.kbpack` que cualquiera puede importar (abajo).

## Aula

La página **Aula** tiene dos pestañas. Todo viaja como archivos que envías como quieras; no hay servidor ni cuentas.

- **Docente:** escribe una tarea (un título, una nota, una fecha de entrega, problemas o giros y ejemplos para ver antes) y pulsa **Guardar archivo de tarea…**. Cuando vuelvan las entregas, **Importar entregas…** (varias a la vez). La app vuelve a juzgar cada diseño entregado, así que la tabla de resultados muestra lo que gana cada diseño; una entrega cuyas declaraciones no coinciden con sus diseños se marca como **Declaraciones distintas**.
- **Estudiante:** **Importar tarea…**, resuelve sus problemas como siempre, escribe tu nombre y pulsa **Guardar entrega…** para devolverla. Un problema de un paquete que no tienes lo dice; instala antes el paquete.

## Paquetes de problemas

Un paquete de problemas es un conjunto de problemas extra que alguien ha compartido como archivo `.kbpack`: la serie de un profesor para su clase, la práctica de entrevistas de un equipo, una colección de la comunidad. Un paquete contiene solo texto y diseños, nunca código.

**Importar.** Pulsa **Importar paquete…** en la página Problemas o en Ajustes y elige el archivo. La app comprueba el paquete antes de instalar nada («Comprobando el paquete…»); un paquete grande puede tardar unos segundos. Las comprobaciones:

- Cada archivo figura en el paquete con su suma SHA-256, y todas deben coincidir. Se rechazan los archivos desconocidos, los que faltan o los que están fuera de sitio.
- Los nombres, los tamaños, los tipos de archivo y el número de entradas están limitados, para que un paquete no pueda escribir fuera de su carpeta ni llenar tu disco.
- Se rechaza el texto con scripts, marcos incrustados o marcado parecido. El texto de un paquete nunca carga imágenes ni sigue enlaces.
- Cada problema se carga y se valida como uno incluido, y se juzga: su diseño de referencia debe superar todas las pruebas y su diseño ingenuo debe fallar una prueba oculta.

Si el paquete las supera, la vista previa **¿Instalar este paquete?** muestra su nombre, autoría, versión, licencia, número de problemas y SHA-256, y qué va a pasar (un paquete nuevo, una actualización o una reinstalación). También dice «Paquete sin firmar, de <autor> (según el propio paquete). Instala solo paquetes de personas en las que confíes.». Los paquetes no van firmados; el nombre del autor es el que pone el propio paquete. Si quien lo compartió publicó el SHA-256, compáralo con el de la vista previa. No se instala nada hasta que pulsas **Instalar**.

**Versiones.** Un paquete solo puede sustituirse por una versión más nueva. Se rechazan las versiones más antiguas y la misma versión con otro contenido.

**Desinstalar.** En Ajustes, **Desinstalar** saca los problemas del paquete del catálogo. Tus envíos se quedan en tu historial.

Los problemas de un paquete llevan una marca y se pueden filtrar con **Origen**. Inicio solo los recomienda si activas **Recomendar en Inicio problemas de los paquetes**.

## Privacidad

KataBox Arch funciona sin conexión. Nunca envía telemetría; Ajustes › Acerca de también lo dice. Tus diseños, tu progreso, tus insignias y tus ajustes se quedan en tu ordenador.

- **Copiar enlace para compartir** no hace ninguna petición de red: el diseño va dentro del enlace, después del `#`, una parte de la dirección web que los navegadores no envían al servidor. Cualquiera a quien le des el enlace puede ver el diseño.
- **Relacionado en KataBox** abre la app KataBox de tu ordenador; no se conecta a internet.
- Un enlace `katabox-arch://` solo abre una página de la app; nunca edita, ejecuta ni envía nada.

La revisión con IA está desactivada hasta que elijas un proveedor en Ajustes › IA. Entonces la app se conecta a ese proveedor solo cuando pulsas **Revisar mi diseño**, **Explicar**, **Enviar** en el entrevistador IA o **Probar la conexión**; con un modelo en tu equipo, nada sale de él. Nunca cambia una puntuación. [Revisión con IA](#revisión-con-ia-opcional) detalla exactamente qué se envía.

## Atajos de teclado

| Atajo | Acción |
| --- | --- |
| Ctrl+K | Abrir o cerrar la paleta de comandos |
| Ctrl+N | Nuevo diseño |
| Ctrl+O | Abrir un diseño |
| Ctrl+S | Guardar |
| Ctrl+Mayús+S | Guardar como |
| Ctrl+Z | Deshacer (Sandbox y problemas) |
| Ctrl+Y o Ctrl+Mayús+Z | Rehacer (Sandbox y problemas) |
| Supr o Retroceso | Borrar la selección del lienzo |
| C | Empezar a conectar desde la tarjeta seleccionada |
| Flechas o Tab, luego Intro | Elegir el destino de una conexión y conectar |
| Esc | Cancelar una conexión o cerrar un selector |
| Alt (al arrastrar) | Colocar una tarjeta libremente, sin ajuste a la cuadrícula |
| Intro (en un elemento de la Biblioteca) | Añadirlo al lienzo |
| Espacio (en una lección) | Pausar o seguir el dibujo |
| 1, 2, 3 (en una lección o en sus preguntas) | Elegir esa respuesta |
| / (con el lienzo vacío) | Buscar en la Biblioteca |
| Flechas izquierda y derecha | Paso anterior y siguiente en una lección, un ejemplo o una tarjeta de concepto |

Al pulsar Tab al principio de una página aparece el enlace **Saltar al contenido**. Ajustes › Acerca de también lista los atajos.

## Solución de problemas

**«Este diseño se guardó con una versión más nueva de KataBox Arch.»** El archivo viene de una versión posterior de la app. Actualiza KataBox Arch para abrirlo. Los archivos más antiguos se abren con normalidad; la app los actualiza al leerlos.

**«No es un archivo de diseño válido de KataBox Arch.»** o **«El archivo es demasiado grande para abrirlo.»** El archivo está dañado, no es un diseño `.kbarch` o supera el límite de 8 MB.

**«El diseño incumple una regla (conexiones, ids o valores), así que no se guardó.»** Busca una conexión que las reglas no permitan o una propiedad fuera de su rango; el inspector muestra el rango permitido cuando escribes un valor.

**«Ninguna solicitud puede atravesar este diseño.»** Conecta un Cliente a un servicio y comprueba que cada tipo de petición del enunciado llega a los componentes que necesita.

**«Este diseño es demasiado grande para un enlace.»** Comparte el archivo `.kbarch` en su lugar.

**«KataBox no está instalado, así que no se puede abrir.»** Relacionado en KataBox abre páginas en la app KataBox. Instala KataBox para abrirlas; los títulos te siguen diciendo qué buscar.

**No se ha instalado un paquete.** «Este paquete no ha superado las comprobaciones de seguridad y contenido» significa que ha fallado alguna comprobación; el diálogo explica por qué en **Motivos**. «Este paquete no puede sustituir al instalado» significa que es más antiguo que el que tienes, o la misma versión con otro contenido. Pide a quien lo creó un paquete corregido o más nuevo.

**Un diseño reciente dice «Archivo no encontrado».** Se ha movido o borrado. Usa **Olvidar** para quitarlo de la lista y **Abrir…** para buscarlo de nuevo.

**Dónde se guardan tus datos.** Tu progreso, tus ajustes, los archivos recientes y los paquetes instalados están en la carpeta de datos de la app. En Windows es `%APPDATA%\dev.katabox.arch`. Tus diseños `.kbarch` están donde los guardaste. Las compilaciones de desarrollo muestran la marca **DATOS DE DESARROLLO** y guardan sus datos en una carpeta aparte terminada en `-dev`, así que nunca tocan tu perfil real.
