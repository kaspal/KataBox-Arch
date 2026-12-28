# KataBox Arch

<img src="apps/desktop/src-tauri/icons/128x128.png" alt="" width="96" height="96" align="right">

**Práctica de diseño de sistemas en tu escritorio, al estilo LeetCode.** KataBox Arch es un entorno libre, de código abierto y sin conexión para practicar diseño de sistemas. Arrastras componentes reales a un lienzo (PostgreSQL, Redis, Kafka, NGINX, S3 y muchos más, con sus nombres de producto reales), los conectas y ejecutas una simulación de tráfico determinista que anima cada petición. Después envías el diseño y unas pruebas ocultas lo califican según los objetivos de latencia, disponibilidad y coste del problema.

[English](README.md)

> **Estado:** versión 1.1.0, solo para Windows. Descarga el instalador desde la [página de versiones](https://github.com/kaspal/KataBox-Arch/releases) o [compílala desde el código](#compilar-desde-el-código). Linux está previsto. KataBox Arch es el proyecto hermano de [KataBox](https://github.com/kaspal/katabox), práctica de programación sin conexión.

## Funciones

- **42 tipos de componente en 163 variantes de producto:** clientes, DNS, CDN, balanceadores de carga, API gateways, servidores de aplicaciones, colas, streams, bases de datos SQL y NoSQL, cachés, almacenamiento de objetos, búsqueda, inferencia de modelos, almacenes vectoriales, data warehouses y lakehouses, entre otros. Regiones, zonas de disponibilidad, grupos de autoescalado y notas adhesivas enmarcan el diseño, y las reglas de conexión explican cada conexión que rechazan.
- **170 problemas en tres áreas:** Básico (90, en los Sets 1–6, de un acortador de URL a un libro mayor bancario entre regiones), Sistemas de IA (40) e Ingeniería de datos (40). 54 fáciles, 62 de dificultad media y 54 difíciles. Cada uno trae un enunciado con objetivos, pruebas visibles y ocultas, tres pistas y una solución comentada.
- **340 giros «¿y si…?»:** cada problema tiene dos (diez veces el tráfico, una región perdida, la mitad del presupuesto, una norma de datos de la UE, la caída de un proveedor, una prueba más dura). Se abren al resolverlo y empiezan desde tu diseño.
- **Modo historia, de 100 usuarios a 100 millones:** un acortador de enlaces a lo largo de 8 capítulos, cada uno desde tu diseño del anterior, con una lección antes y un día de juego después.
- **12 días de juego:** simulacros de incidentes en vivo. Algo falla en un momento que no conoces; vigila las alertas, sigue el runbook y mitiga mientras corre el reloj. Se puntúa el tiempo hasta actuar y recuperarse, las peticiones fallidas y el coste, con una línea de tiempo y repeticiones exactas.
- **20 repeticiones de caídas:** observa paso a paso cómo se desarrolla un tipo de incidente real (una tormenta de reintentos, una estampida de caché, un split brain, un cambio de configuración erróneo), luego arréglalo y envía tu solución. Cada una enlaza a informes públicos de incidentes reales (39 en total).
- **13 ejercicios «Encuentra el fallo»:** diseños que parecen correctos y aguantan un día normal, pero tienen un fallo que una prueba deja al descubierto. Tres empiezan con **¿Cuál?**: elige la pieza que no se puede perder.
- **El simulador:** determinista, con las peticiones dibujadas mientras viajan y la carga a la vista en cada pieza. Pregunta **¿Y si…?** mientras se ejecuta: una pieza se cae, va lenta o se vacía, o el tráfico se triplica. Modela la conmutación por error, el retraso de replicación y las lecturas obsoletas, los reintentos y timeouts de los clientes, los circuit breakers, el descarte de carga y el autoescalado. **Buscar el punto de ruptura** averigua cuánto tráfico aguanta un diseño, y los costes salen de precios de lista citados.
- **El juez:** pruebas ocultas con picos, nodos caídos y claves calientes; una puntuación sobre 100 por corrección, coste y margen de latencia; pulsa cualquier prueba en los resultados para verla en tu diseño, y una fallida se ve desde justo antes de romperse, también las ocultas; una vez resuelto, **Comparar con la referencia**; y un gráfico de coste frente a latencia de cada ejecución que envías, junto a los diseños de referencia e ingenuo.
- **¿Qué preguntaría un revisor?** Al enviar, la app apaga las piezas de tu diseño, una a una, y pregunta por las que duelen; con un clic ves justo esa ejecución. Otras 357 preguntas, escritas una a una, tratan lo que cada problema esconde y ninguna prueba muestra. Nunca cambian la puntuación.
- **Modo estricto:** en 169 problemas ya resueltos, cada pieza se pierde una vez y el diseño tiene que seguir cumpliendo dentro del presupuesto.
- **«El mismo SLO por la mitad de coste»:** 75 problemas tienen un reto de coste que se abre al resolverlos: vuelve a pasar todas las pruebas con la mitad del presupuesto de la referencia (o entre un 20 y un 45 % menos, donde la mitad no es posible).
- **80 lecciones en 13 módulos**, desde una sola petición hasta un sistema en tres regiones: un dibujo vivo que cambia con cada paso, una pregunta antes de la respuesta, un resumen y unas pocas preguntas al final. El simulador midió todos sus números, y casi todas se abren en el Sandbox con su diseño y su tráfico.
- **Práctica que se ve:** 20 veces **Arregla el incidente**, 20 veces **Encuentra el punto débil**, 15 veces **Completa el diseño** (cada respuesta muestra lo que hace, también las malas) y un repaso rápido de cada módulo.
- **Haz crecer un sistema:** 16 sistemas completos en cinco tamaños, con un control deslizante. Mira qué se añade, qué se va y por qué.
- **Ejemplos:** 37 recorridos animados que construyen un diseño paso a paso con tráfico en vivo, señalan la cifra que cambió, explican los términos mientras lees y terminan con una comprobación de dos preguntas.
- **Aprender:** una página con tu siguiente lección y todo lo que enseña; la Guía de componentes (42 entradas, todas abren con una tarjeta de concepto animada), **Las piezas en acción** (cómo se comportan doce piezas, en pequeñas imágenes en movimiento), 10 patrones, 12 guías de decisión, un glosario de 62 términos y una chuleta de números con 43 cifras.
- **Practicar:** 8 itinerarios, 156 preguntas de repaso con repetición espaciada de las que fallas, 416 ejercicios de estimación a ojo de buen cubero con un entrenador que muestra cuánto te desviaste y la solución paso a paso, tarjetas de cifras en un mazo diario, un modo entrevista con temporizador y balance final, e insignias.
- **Una sola imagen viva:** todos los diseños de la app son el mismo diagrama en movimiento, visto de lado (Iso) o desde arriba (2D), y se puede editar en los dos. Una bola es una petición, un anillo su respuesta y una cruz un fallo. Temas Papel, Tinta y Plano; una **vista de secuencia** del camino de una petición, con el tiempo de cada paso.
- **Comprobación mientras editas:** tras cada cambio la app prueba un día normal, muestra lo ocupada que está cada pieza y dice qué se rompe primero. En entrevistas, retos de coste y tareas de clase no dice nada.
- **Escribe tus propios problemas** en la app y compruébalos como los incluidos; luego compártelos como paquetes. **Paquetes de problemas:** comparte colecciones de problemas como archivos `.kbpack`. Un paquete solo contiene texto y diseños, y cada importación se comprueba primero (sumas de verificación, tamaños, marcado) y se califica antes de instalar nada.
- **Modo aula:** tareas y entregas como archivos; la app del docente vuelve a juzgar cada diseño entregado. Sin servidor y sin cuentas.
- **Exportar:** un documento de diseño (diagramas, requisitos, cifras medidas, costes, riesgos) en Markdown o PDF, imágenes PNG y SVG, un vídeo WebM de una ejecución, diagramas Mermaid, la Guía impresa en PDF o en HTML listo para imprimir, y un enlace para compartir que un visor web de solo lectura reproduce en el navegador.
- **Importa un `docker-compose.yml`** como diseño de partida.
- **Accesibilidad:** conexiones con el teclado, alto contraste, movimiento reducido y colores que siempre van con un icono o una etiqueta.
- **Tres idiomas de interfaz:** inglés y español, incluidos todos los problemas, pistas y entradas de la Guía, y portugués de Brasil para la app, los problemas, los ejemplos y las guías de decisión. Las 80 lecciones y su práctica están en inglés y español.

## Capturas de pantalla

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-ink.png">
  <img src="docs/images/home-paper.png" alt="Inicio: un pequeño sistema en marcha con peticiones y respuestas en sus conexiones, el problema que continuar y qué hacer después">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/solve-ink.png">
  <img src="docs/images/solve-paper.png" alt="Resolviendo un problema en 2D durante una ejecución: la biblioteca, el diseño con la carga de cada pieza, el panel con la línea de latencia y los objetivos">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/watch-iso-ink.png">
  <img src="docs/images/watch-iso-paper.png" alt="La misma ejecución en Iso: piezas sólidas, peticiones como bolas, respuestas como anillos y mensajes como cápsulas">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/lesson-ink.png">
  <img src="docs/images/lesson-paper.png" alt="Una lección: el dibujo vivo con los números de este paso y, al lado, el texto, los pasos y el diseño para abrir en el Sandbox">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/guide-ink.png">
  <img src="docs/images/guide-paper.png" alt="Una entrada de la Guía de componentes: la pieza en acción, cuándo usarla o evitarla y qué se puede ajustar">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-ink.png">
  <img src="docs/images/results-paper.png" alt="Resultados tras un envío, junto al diseño: las pruebas con lo que se rompió, qué probar y la puntuación">
</picture>


Las capturas muestran la interfaz en inglés; la app también está en español.

## Cómo funciona

1. **Diseña:** elige un problema, lee sus objetivos y construye un diseño en el lienzo.
2. **Ejecuta:** reproduce una prueba en vivo y mira dónde se acumulan, se ralentizan o fallan las peticiones.
3. **Califica:** envía el diseño; se ejecutan todas las pruebas, también las ocultas, y recibes un veredicto por prueba y una puntuación.
4. **Aprende:** las pistas, la solución comentada, la Guía y el diseño de referencia muestran lo que se te escapó.

La simulación es determinista: el mismo diseño con la misma semilla da siempre el mismo resultado, en cualquier equipo. También está simplificada a propósito. Cada cifra que usa es una cita, una regla práctica o una decisión de modelado, y [docs/calibration.md](docs/calibration.md) indica cuál (en inglés).

## Requisitos del sistema

- **Windows 10 u 11 de 64 bits (x64).**
- **WebView2.** Viene con Windows 10 y 11.
- **Espacio en disco:** unos 16 MB (la app y su contenido integrado).

Linux aún no está disponible.

## Compilar desde el código

Necesitas Rust (estable, 1.99 o posterior; consulta `rust-toolchain.toml`), Node 22 o posterior y pnpm 10.

```sh
pnpm install
pnpm dev               # ejecutar la app
cargo test             # pruebas de Rust
pnpm test              # pruebas de la interfaz
pnpm release:build     # generar los instaladores
```

Las compilaciones no llevan firma de código, así que Windows SmartScreen puede mostrar «Windows protegió su PC» al ejecutar un instalador. Pulsa **Más información** y luego **Ejecutar de todas formas**.

[docs/development.md](docs/development.md) describe la estructura del proyecto y todas las comprobaciones (en inglés).

## Dónde se guardan tus datos

| Qué | Dónde |
| --- | --- |
| Tu progreso, envíos, borradores, repasos, ajustes y archivos recientes (`user.db`), los paquetes de problemas instalados (`packs\`) y una copia de seguridad de `user.db` hecha antes de cada actualización de su formato | `%APPDATA%\dev.katabox.arch` |
| Los datos propios de la vista web (WebView2) | `%LOCALAPPDATA%\dev.katabox.arch` |

Tus diseños `.kbarch` están donde los guardes. Las compilaciones de desarrollo guardan sus datos en carpetas aparte terminadas en `-dev` y muestran la etiqueta **DEV DATA**.

## Sin conexión y privada

- KataBox Arch funciona totalmente sin conexión. No hace ninguna petición de red mientras se ejecuta.
- Sin telemetría, sin cuenta y sin comprobación de actualizaciones.
- Previsto: una revisión de tu diseño con IA. Será opcional, usará tu propia clave con el proveedor que elijas y nunca cambiará una puntuación.

## Documentación

- [Guía de usuario](docs/user-guide.es.md) ([in English](docs/user-guide.md))
- [Cómo crear problemas](docs/problem-authoring.md) (en inglés)
- [Cómo crear paquetes](docs/pack-authoring.md) (en inglés)
- [Calibración: cada cifra y su fuente](docs/calibration.md) (en inglés)
- [Problemas conocidos](docs/known-issues.md) (en inglés)
- [Empaquetado](docs/packaging.md) (en inglés)
- [Notas para Linux (WebKitGTK)](docs/linux-webkitgtk.md) (en inglés)
- [Registro de cambios](CHANGELOG.md) (en inglés)
- [Privacidad](PRIVACY.md), [Política de seguridad](SECURITY.md) y [Cómo contribuir](CONTRIBUTING.md) (en inglés)

## Marcas

Los nombres de productos que aparecen como variantes pertenecen a sus dueños; KataBox Arch no está afiliada a ellos.

## Licencia

- Código: [MIT](LICENSE-MIT) o [Apache-2.0](LICENSE-APACHE), a tu elección.
- Problemas, Guía y demás contenido (`content/`): [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).
- Avisos de terceros: [docs/third-party-notices.md](docs/third-party-notices.md); las compilaciones de publicación incluyen los textos completos de las licencias (`pnpm notices`).
