# Solución comentada

## Adónde va la carga

Tres partes del diseño mantienen algo durante mucho tiempo, y cada una se dimensiona por cuánto mantiene a la vez.

- **Conexiones.** Un millón de WebSockets a 20 KB cada uno son unos 20 GB de memoria de pasarela. Una instancia de Phoenix Channels mantiene hasta 1 000 000 de conexiones, pero con los 8 GB de Memoria por defecto solo unas 419 000; con 16 GB, unas 838 000. Dos instancias de 16 GB mantienen unos 1,68 millones, así que un millón las llena en un 60 % más o menos.
- **Streams en los Servidores de aplicaciones.** Un Servidor de aplicaciones mantiene su hueco hasta que la respuesta se ha enviado, unos 6 s. En el pico de 150 mensajes por segundo son unos 900 huecos ocupados a la vez (la ley de Little), muchos más que los 2 × 64 por defecto.
- **Respuestas en las GPU.** Es la parte cara, y de la que depende el tiempo hasta el primer token.

Antes del primer token, un mensaje necesita 200 ms más la lectura de su prompt a 5000 tokens por segundo: 0,2 + 1000 ÷ 5000 = 0,4 s para uno típico, 0,6 s para uno largo. Ese es el tiempo hasta el primer token cuando hay un hueco libre, y el límite es 1 s. Con B de los 64 huecos de una GPU ocupados, cada respuesta se escribe a 80 × (1 − 0,5 × B ÷ 64) tokens por segundo, así que una GPU llena escribe como mucho 64 × 40 = 2560 tokens por segundo. Y cuando los 64 huecos están ocupados, un mensaje nuevo espera uno: la espera se suma a su tiempo hasta el primer token, y crece mientras lleguen más mensajes de los que salen.

En el pico, 150 mensajes por segundo de 300 tokens típicos son 45 000 tokens por segundo: unas 18 GPU con lotes llenos. Esa es la trampa. Los lotes llenos son justo el punto en el que los mensajes empiezan a esperar, y la respuesta media es más larga que la típica (las respuestas largas la suben), así que 18 GPU son menos que la capacidad con lotes llenos, no más.

## El diseño de referencia

Un Cliente móvil con un Tiempo límite de 60 000 ms se conecta a una tarjeta de Gateway de WebSocket Phoenix Channels con 2 instancias y 16 GB de Memoria. La pasarela pasa los mensajes a una tarjeta de Servidor de aplicaciones Go con 4 instancias y una Concurrencia por instancia de 512. Los Servidores de aplicaciones llaman a cuatro tarjetas vLLM en GPU, los nodos de GPU A a D, cada una con 7 Instancias y Huecos de lote por GPU en 64: 28 GPU. Cuesta unos 20 972 $ al mes: 20 552 $ de las 28 GPU, 280 $ de los Servidores de aplicaciones y 140 $ de las pasarelas.

En una tarde normal las GPU están ocupadas un 28 % más o menos, el p95 del tiempo hasta el primer token es de unos 614 ms (el tiempo de lectura de los prompts largos: nada espera) y el p95 de la respuesta entera es de unos 10,7 s. En el pico las GPU están ocupadas un 49 % más o menos, más o menos la mitad de los huecos de cada GPU, y el p95 del tiempo hasta el primer token se queda en unos 614 ms: el pico nunca llena un lote, así que ningún mensaje espera un hueco. El p95 de la respuesta entera sube a unos 12,1 s, porque los lotes más llenos escriben cada respuesta un poco más despacio. Los Servidores de aplicaciones están ocupados un 43 % más o menos. No hay errores.

Por qué cambia cada ajuste:
- **Tiempo límite del Cliente de 60 000 ms.** Una respuesta tarda varios segundos en llegar, y las más largas pasan de 30 s en un lote ocupado; los 5 s por defecto las cortarían.
- **Memoria de la pasarela de 16 GB.** Con los 8 GB por defecto, dos instancias mantienen unas 838 000 conexiones, menos de un millón, y "Una tarde normal" falla de inmediato (alrededor de un 99,9 % de errores).
- **Concurrencia por instancia 512 en los Servidores de aplicaciones, 4 instancias.** En el pico hay unos 900 streams abiertos. Con 4 instancias con los 64 huecos por defecto, los Servidores de aplicaciones descartan mensajes incluso en una tarde normal (alrededor de un 14,5 % de errores).
- **Huecos de lote por GPU 64.** El valor por defecto de la tarjeta vLLM es 16. Con 16 huecos una GPU llena escribe solo 640 tokens por segundo: las mismas 28 GPU van llenas en una tarde normal, y el p95 de la respuesta entera es de unos 43,8 s.
- **28 GPU en cuatro nodos.** El pico deja libres la mitad de los huecos más o menos. 24 GPU también pasan (ocupadas un 62 % más o menos en el pico, con los mismos 614 ms); 21 GPU están al límite, con un p95 del tiempo hasta el primer token de unos 1,55 s en una ejecución y un aprobado en otras.

El reto de coste no encontró un diseño por debajo del 80 % del coste de la referencia que pase (el mejor costaba el 89 %): las GPU son el 98 % de la factura, y una flota lo bastante pequeña para ahorrar una quinta parte llena sus lotes en el pico.

## Por qué falla el primer intento

Un primer intento habitual dimensiona la flota por los tokens del pico con lotes llenos: 150 × 300 = 45 000 tokens por segundo, divididos entre 2560, son 17,6, así que 18 GPU en tres nodos de 6. Con el mismo cliente, las mismas pasarelas y los mismos Servidores de aplicaciones cuesta unos 13 632 $ al mes, y pasa "Una tarde normal": las GPU están ocupadas un 49 % más o menos, el p95 del tiempo hasta el primer token es de unos 614 ms y el p95 de la respuesta entera de unos 12,1 s.

En el pico, cada una de las 18 GPU recibe unos 8,3 mensajes por segundo, y con la respuesta media más larga que los 300 tokens típicos, eso pide más de los 2560 tokens por segundo que puede escribir una GPU llena. Los lotes se llenan (ocupadas un 93 % más o menos durante la ejecución) y los mensajes nuevos hacen cola esperando un hueco. La cola crece durante los 3 minutos enteros: el p95 del tiempo hasta el primer token es de unos 26,7 s contra un límite de 1 s, y el p95 de la respuesta entera de unos 37,4 s contra 20 s. Casi no hay errores (la app espera hasta 60 s); los usuarios solo miran una burbuja vacía.

La idea es esta: en un producto con streaming, el tiempo hasta el primer token es la latencia que sienten los usuarios, y depende de una sola cosa, si hay un hueco de lote libre cuando llega el mensaje. Una GPU escribe más tokens con un lote lleno, que es justo cuando no quedan huecos libres. Dimensiona la flota para que el pico deje sitio en cada lote, y dimensiona las pasarelas y los Servidores de aplicaciones por lo que mantienen a la vez, no por peticiones por segundo.

## Lo que el simulador deja fuera

La calidad de las respuestas no se simula. El stream en sí no se simula token a token: el WebSocket trae el mensaje y la respuesta cuenta como terminada cuando se escribe su último token; el trabajo de las pasarelas por cada token enviado no se modela. La lectura del prompt (prefill) no se frena aquí con un lote ocupado, una simplificación: en una GPU real, los prompts largos compiten con las respuestas que se están escribiendo. La memoria de la GPU no se simula, así que el límite de 64 respuestas por GPU viene del enunciado. La ralentización del lote es una línea recta, una decisión de modelado. No se simula arrancar nodos de GPU ni cargar el modelo, y una tarjeta de Inferencia de modelos no se puede autoescalar aquí; una flota real escalaría entre la tarde tranquila y el pico. El precio de la GPU es la cifra didáctica del registro.

## Para probar

- Quita un nodo de la referencia (tres nodos de 7) y ejecuta el pico. Después, tres nodos de 8.
- Pon los Huecos de lote por GPU de la referencia en el valor por defecto de la tarjeta, 16, y ejecuta "Una tarde normal". Cuenta los tokens por segundo que puede escribir una GPU.
- Vuelve a poner la Memoria de la pasarela en 8 GB y cuenta las conexiones que mantienen dos instancias.
