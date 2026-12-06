# Editorial

## Hacia dónde va la carga

La mayoría de las peticiones nunca llega a tus servidores. En el pico, 300 descargas y 100 subidas de partes por segundo van directamente del navegador a S3 con un enlace firmado. La app solo ve dos tipos de petición: 50 creaciones de enlace y 50 subidas terminadas por segundo.

Crear un enlace es rápido: una escritura en la base de datos. Una subida terminada no lo es. Antes de que su enlace quede activo, el archivo se analiza, y un análisis tarda unos 1,5 segundos de mediana y hasta unos 4 segundos. Quien espere al análisis ocupa un hueco durante todo ese tiempo. Con la mediana, 50 análisis por segundo × 1,5 s mantienen ocupados unos 75 huecos. La prueba oculta añade 4 segundos a cada análisis durante 40 segundos: entonces 50 × 5,5 s son unos 275 huecos ocupados, y el navegador abandona cualquier petición que espere más de 5 segundos.

## El diseño de referencia

El Cliente llega directamente a S3 para las partes de archivo, y a la API de enlaces (Go, 2 instancias, detrás de un AWS ALB) para los enlaces y las subidas terminadas. La API de enlaces escribe en PostgreSQL. Para una subida terminada, registra la subida, publica un trabajo de análisis en una cola SQS y responde. Los workers de análisis Celery (3 instancias, concurrencia 64) toman los trabajos, llaman al analizador y marcan el enlace como activo en PostgreSQL.

Cuesta unos 2489 $ al mes: S3 1697 $ (casi todo por las 100 subidas de partes por segundo, cada una cobrada como escritura a 5,00 $ por millón), PostgreSQL 260 $, los workers de análisis 210 $, SQS 157 $, la API de enlaces 140 $ y el ALB 25 $. «Un día normal» pasa sin errores y con un p95 de unos 1635 ms: el p95 es el tiempo de una subida terminada hasta que su enlace está activo, que es sobre todo el análisis. La API de enlaces está ocupada en torno al 1 %; los workers de análisis, en torno al 45 %.

«El proveedor de análisis se vuelve lento» dura 120 segundos, con 4 segundos más en cada análisis de los 20 s a los 60 s, y admite un p95 de 60 s. Pasa sin errores, sin análisis perdidos y con un p95 de unos 2791 ms. La API de enlaces no lo nota: responde a una subida terminada en cuanto el trabajo está en la cola. Los workers de análisis suben a una ocupación media en torno al 70 %, y los enlaces quedan activos unos segundos más tarde de lo normal.

Estas propiedades cambian respecto a su valor por defecto:
- **Workers de análisis: 3 instancias, concurrencia 64** (por defecto 2 y 8). Un hueco de worker se ocupa durante todo el análisis, y la prueba lenta necesita unos 275 a la vez; 3 × 64 = 192 huecos atienden la mayor parte, y la cola guarda el resto unos segundos. Con 2 instancias (128 huecos) la prueba sigue pasando, pero los workers están ocupados en torno al 93 % y el p95 crece a unos 11,4 s. Un hueco de análisis pasa casi todo el tiempo esperando al proveedor, así que una concurrencia alta sale barata.

Para el reto de coste, un diseño de prueba cuesta unos 1962 $, el 79 % de la referencia. Los dos diseños pagan un precio de escritura por cada parte subida, que es la mayor parte de cualquiera de las dos facturas.

## Por qué falla el primer intento

El primer diseño obvio tiene el mismo camino directo a S3, el ALB, la API de enlaces y PostgreSQL, pero la API de enlaces llama ella misma al analizador, dentro de la petición de subida terminada, y responde cuando el enlace está activo. Cuesta unos 2122 $ al mes. Pasa «Un día normal» con un p95 de unos 1511 ms y cerca del 0,017 % de errores (los análisis más lentos ya rozan el límite de 5 segundos del navegador). La API de enlaces está ocupada en torno al 63 %: sus 128 huecos pasan casi todo el tiempo esperando análisis.

El analizador lento lo rompe. Cada subida terminada ocupa ahora un hueco de la API de enlaces durante 5 segundos o más. 50 por segundo necesitan más huecos de los que tiene la API, así que las peticiones se encolan detrás y el navegador abandona a los 5 segundos. Falla cerca del 3,285 % de todas las peticiones, con un límite del 0,1 %. La API de enlaces está ocupada de media en torno al 78 % durante los 120 segundos de la prueba, aunque la ralentización es solo un tercio de ellos. En tu lado no se rompió nada: un servicio externo se volvió más lento, y tu app tuvo sus hilos ocupados mientras esperaba.

La lección: el trabajo de la app es firmar y registrar. Los bytes van directos al almacenamiento de objetos, y todo lo lento que no tiene que pasar mientras el usuario espera, como un análisis de malware, va por una cola a workers dimensionados para ello.

## Lo que el simulador deja fuera

La transferencia de bytes en sí apenas se modela: subir una parte cuesta una escritura en el almacenamiento de objetos y descargarla una lectura más el precio de transferencia de una respuesta pequeña, sea cual sea el tamaño real de la parte, y el ancho de banda de red no se simula. Por eso, en los dos diseños, los bytes nunca tocan tus servidores: la ruta lleva las partes de archivo directamente al almacenamiento de objetos, así que el problema no puede mostrar lo que costaría pasar gigabytes por un servidor de aplicaciones (en la vida real, tarjetas de red y conexiones abiertas mucho tiempo). Firmar un enlace es aquí una escritura en la base de datos; la firma real es un cálculo local con una clave secreta. El tiempo del análisis según el tamaño es una sola curva de latencia, y el veredicto del proveedor (limpio o infectado) no se simula.

## Cosas que probar

- Quita la cola de la referencia para que la API de enlaces analice en línea, y ejecuta la prueba oculta. ¿Qué tipos de petición fallan?
- Pon los workers de análisis en 2 instancias en la referencia y ejecuta la prueba oculta. Observa la cola y el p95.
- Añade una CDN delante de S3 para las descargas. ¿Cambian las descargas algo que puedas medir aquí?
