# Solución comentada

## Adónde va la carga

Un fragmento son unos 250 + 15 = 265 tokens. En una hora normal, 80 fragmentos por segundo son 4800 peticiones por minuto y unos 1,3 millones de tokens por minuto: el 60 % del límite de peticiones de la cuenta y alrededor del 21 % de su límite de tokens. A las 9 de la mañana es el triple: 14 400 peticiones por minuto, el 180 % del límite de peticiones, y unos 3,8 millones de tokens por minuto, todavía solo alrededor del 64 % del límite de tokens. Muchas llamadas pequeñas chocan con el límite de peticiones mucho antes que con el de tokens.

El pico de las 9 no es una ráfaga. El cubo del proveedor guarda lo de un minuto, así que absorbe un pico corto; una mañana de reuniones lo vacía en un minuto más o menos y sigue. Y el tráfico es constante todo el día, todos los días: la forma en la que tus propias GPU salen más baratas.

En una GPU, un fragmento tarda 5 ms más 250 tokens leídos a 5000 por segundo (unos 55 ms) antes de su primera palabra, y después 15 tokens a 80 × (1 − 0,5 × B ÷ 64) por segundo, donde B es el número de huecos ocupados: unos 0,25 s con un lote ligero, unos 0,43 s con uno lleno. A las 9, 240 fragmentos por segundo de un tercio de segundo más o menos son unos 80 fragmentos en curso (la ley de Little). Dos GPU tienen 128.

## El diseño de referencia

El Cliente web envía los fragmentos a un AWS ALB, que los reparte entre una tarjeta de Servidor de aplicaciones Go (2 instancias). Los Servidores de aplicaciones llaman a una tarjeta NVIDIA Triton con sus 2 Instancias por defecto (2 GPU) y Huecos de lote por GPU en 64, con Tipo de modelo "Chat (generación de texto)". Cuesta unos 1633 $ al mes: 1468 $ de las 2 GPU, 140 $ de los Servidores de aplicaciones y 25 $ del ALB.

En una hora normal las GPU están ocupadas un 18 % más o menos y el p95 es de unos 479 ms. A las 9 están ocupadas un 59 % más o menos (unos 80 de 128 huecos, como se estimó) y el p95 es de unos 645 ms, un tercio del límite, sin errores. Los Servidores de aplicaciones están ocupados un 61 % más o menos: cada uno mantiene su hueco durante toda la llamada, unas 80 llamadas a la vez de 2 × 64 = 128 huecos.

Por qué cambia cada ajuste: solo el Tipo de modelo, del "Clasificador" por defecto de la tarjeta (un token de salida) a "Chat (generación de texto)", porque el modelo escribe la transcripción token a token. Todo lo demás son los valores por defecto de la tarjeta.

Otros tamaños:
- **Una sola GPU** pasa una hora normal (p95 de unos 540 ms, ocupada un 39 % más o menos) y falla a las 9: 240 fragmentos por segundo necesitan unos 80 huecos de sus 64, el lote va lleno y la cola se desborda. Fallan alrededor del 87,9 % de los fragmentos.
- **Menos huecos de lote** recortan el rendimiento: con 16 huecos por GPU, un lote lleno hace unos 74 fragmentos por segundo en dos GPU, menos que los 80 de una hora normal, y falla hasta la hora normal.

El reto de coste no encontró nada más barato que pase: el diseño son dos GPU con sus valores por defecto y una capa fina de Servidores de aplicaciones.

## Por qué falla el primer intento

Un primer intento habitual envía cada fragmento a la API de OpenAI, con los Servidores de aplicaciones en una Concurrencia por instancia de 256, porque cada llamada alojada tarda más de un segundo y el Servidor de aplicaciones la espera (con los 64 por defecto, alrededor del 84,1 % de los fragmentos fallan a las 9 solo por los Servidores de aplicaciones). Cuesta unos 140 725 $ al mes, casi todo tokens, y pasa "Una hora normal" con un p95 de unos 1424 ms.

A las 9 envía 14 400 peticiones por minuto contra un límite de 8000. Lo de un minuto que guarda el cubo se acaba más o menos un minuto después de empezar el pico, y desde entonces casi la mitad de las llamadas reciben un 429. Fallan alrededor del 15,2 % de los fragmentos en la prueba, contra un límite del 1 %. Los tokens no son el problema: se quedan por debajo de dos tercios de su límite.

Repartir las llamadas entre un segundo proveedor alojado sí pasa: con la API de OpenAI y la API de Gemini en paralelo, cada una ve 7200 peticiones por minuto a las 9, y la prueba pasa con un p95 de unos 1368 ms. Cuesta unos 144 153 $ al mes, unas 88 veces la referencia, y cada día a las 9 va al 90 % de los límites de peticiones de dos proveedores.

La idea es esta: los límites de un modelo alojado se cuentan en peticiones además de en tokens, y muchas llamadas pequeñas chocan primero con el límite de peticiones. Cuando el volumen es constante y alto, ejecutar el modelo en tus propias GPU quita el límite y la factura de tokens; dimensiona las GPU por las llamadas en curso en tu pico, fragmentos por segundo × segundos por fragmento, con margen.

## Lo que el simulador deja fuera

La calidad del reconocimiento de voz no se simula: el modelo abierto, los alojados, un lote lleno y uno vacío dan la misma transcripción para el simulador. El simulador da a cada tarjeta alojada los límites completos de la cuenta; un proveedor real los cuenta para toda la cuenta, así que una segunda clave con el mismo proveedor no ayudaría, como dice el enunciado. El audio de un fragmento se cuenta como tokens de entrada a los precios de texto de la tarjeta, una simplificación didáctica. La memoria de la GPU no se simula (el límite de 64 fragmentos por GPU viene del enunciado), la ralentización del lote es una línea recta (una decisión de modelado), y no se simula arrancar servidores de GPU ni cargar el modelo. Los precios son las cifras didácticas del registro.

## Para probar

- Ejecuta el primer intento a las 9 y busca el segundo en que empiezan los 429.
- Da a la tarjeta Triton de la referencia 1 Instancia y ejecuta las 9. Compara los fragmentos en curso con los huecos.
- Pon los Huecos de lote por GPU en 16 y ejecuta "Una hora normal". ¿Por qué un lote más pequeño lo hace más lento, y no más rápido?
