## 1

Hay tres cosas que dimensionar, y cada una mantiene algo durante mucho tiempo: las pasarelas mantienen conexiones, los Servidores de aplicaciones mantienen un hueco por cada respuesta mientras se envía, y las GPU mantienen un hueco de lote por cada respuesta. Para cada una, calcula cuántas se mantienen a la vez en el pico.

## 2

El tiempo hasta el primer token es de unos 0,4 s para un prompt típico, 0,6 s para uno largo, siempre que haya un hueco de lote libre. En cuanto todos los huecos de una GPU están ocupados, los mensajes nuevos esperan uno, y la espera va directa al tiempo hasta el primer token. Una GPU escribe más tokens con un lote lleno, así que dimensionar la flota para escribir los tokens del pico con lotes llenos es justo el tamaño en el que los mensajes empiezan a esperar. Dimensiónala para que el pico siga dejando libres la mitad de los huecos más o menos.

## 3

Un Cliente móvil con un Tiempo límite de 60 000 ms se conecta a una tarjeta de pasarela Phoenix Channels con 2 instancias y 16 GB de Memoria (unas 838 000 conexiones cada una). Detrás, una tarjeta de Servidor de aplicaciones Go con 4 instancias y Concurrencia por instancia 512. La flota: cuatro tarjetas vLLM en GPU de 7 Instancias cada una (28 GPU), con Huecos de lote por GPU en 64.
