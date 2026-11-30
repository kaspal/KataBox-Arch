# Solución comentada

## Adónde va la carga

En el pico llegan 1000 llamadas por segundo: 600 de 20 clientes normales (30 cada uno), 390 del cliente más grande y 10 del cliente cuyo trabajo se va a desbocar. La mitad de cada grupo llega a us-east y la otra mitad a eu-west. Cada llamada que pasa cuesta una llamada al proveedor de datos de mapas, que permite 1700 por segundo para la cuenta.

El día normal usa 1000 de esas 1700. El peligro es el trabajo desbocado. En la prueba oculta envía 300 veces su ritmo habitual, 3000 llamadas por segundo, 1500 en cada región. Si los limitadores dejan pasar solo lo que permite su plan, 500 en total, el proveedor ve 990 + 500 = 1490 llamadas por segundo, por debajo de 1700. Si dejan pasar el doble, ve unas 1990, y unas 290 llamadas por segundo vuelven como 429, para todos los clientes.

Dónde está el limitador es la otra mitad del problema. Un Rate Limiter guarda sus cuentas en su propio almacén, así que solo sabe de las llamadas que pasan por él:
- **Un solo limitador para las dos regiones** cuenta cada clave con exactitud, pero cada llamada desde Europa cruza hasta él y vuelve: 70 ms en cada sentido, antes de que empiece la búsqueda.
- **Un limitador por región** mantiene las llamadas en local, pero ninguno sabe lo que ha dejado pasar el otro. Si cada uno permite a una clave las 500 completas, una clave que llama desde las dos regiones consigue 1000.

La salida es repartir el límite global: el limitador de cada región permite a una clave la parte de su región, de modo que las partes suman el plan. Aquí el tráfico es parejo, así que a cada región le tocan 250.

## El diseño de referencia

Cada región tiene su propio camino: la tarjeta Client de sus clientes, un Rate Limiter (Redis token bucket) con un límite de 250 peticiones por segundo por clave y On failure en Open, y una Lookup API de 2 instancias de Go App Server que llama al proveedor. Nada cruza entre las regiones.

Cuesta unos 340 $ al mes: 140 $ la Lookup API de cada región y 30 $ cada limitador. Un día normal tiene un p95 de unos 76 ms, sin errores.

«El trabajo de un cliente se desboca en todo el mundo» multiplica por 300 las llamadas del trabajo desbocado. Cada limitador deja pasar 250 por segundo y rechaza el resto, lo que cuenta como un éxito. El proveedor ve unas 1490 llamadas por segundo y no rechaza ninguna: el p95 es de unos 75 ms, sin errores.

«Un limitador pierde su almacén de contadores» mata el almacén del limitador de us-east del segundo 20 al 50. Con On failure en Open, deja pasar todas las llamadas, sin límite, mientras el almacén no está. Nadie lo nota: ningún error, un p95 de unos 75 ms. Durante esos 30 s, un trabajo desbocado en us-east no tendría límite; es el precio de mantener la API en pie, y el límite propio del proveedor sigue ahí detrás.

Propiedades que cambian respecto a su valor por defecto:
- **Límite de 250 peticiones por segundo por clave** (por defecto, 1000). La mitad del plan de 500, porque cada región ve la mitad de las llamadas de cada clave. También tiene que dejar sitio a los clientes reales: el más grande envía unas 195 por segundo en cada región. Al ajustarlo, 200 todavía pasaba, y 180 rechazaba parte de sus llamadas: un 2,8 % de errores en un día normal. Por arriba, hasta unas 330 por segundo en cada una todavía pasaban, porque al proveedor le quedaba un poco de margen, pero eso le da al trabajo desbocado 660 por segundo, más que su plan.
- **On failure en Open** (por defecto, Closed). Un limitador que no puede contar no debe convertirse en una caída. Con Closed, el limitador rechaza todas las llamadas de su región mientras su almacén no está.
- **Ritmo de 500 en cada Client** (por defecto, 1000). Las dos tarjetas Client se reparten el pico según su ritmo, así que con ritmos iguales la mitad del tráfico va a cada región.

## Por qué falla el primer intento

El primer intento habitual pone un Rate Limiter en cada región, para mantener las llamadas en local, y le da a cada uno las 500 por segundo del plan, con On failure en su valor por defecto, Closed. Cuesta los mismos 340 $ y supera un día normal con el mismo p95 de unos 76 ms.

Primero falla la prueba visible: cuando el limitador de us-east pierde su almacén, rechaza todas las llamadas de us-east durante 30 s, un 24,8 % de la ejecución.

Arregla eso, y la prueba oculta lo sigue rompiendo. El trabajo desbocado llama desde las dos regiones, y cada limitador deja pasar 500 por segundo: 1000 en total, el doble de su plan. Con las llamadas de todos los demás, al proveedor se le piden unas 1990 llamadas por segundo frente a sus 1700, y rechaza el resto. La ejecución termina con un 6,6 % de errores, la mayoría búsquedas de otros clientes. Cada limitador hizo su trabajo; juntos permitieron el doble.

El otro primer intento, un solo limitador en us-east para las dos regiones, cuenta bien pero falla un día normal: cada llamada desde Europa cruza el océano hasta el limitador y vuelve, y el p95 es de unos 335 ms frente al objetivo de 150 ms.

La idea es esta: un límite que es global por contrato tiene que aplicarse como un único número. Sin una llamada entre regiones por petición, eso quiere decir darle a cada región una parte, a la medida de su tráfico. Y un limitador tiene que dejar pasar cuando falla: protege el producto, y nunca debe ser lo que lo tira.

## Lo que el simulador deja fuera

Un reparto fijo a partes iguales funciona aquí porque las llamadas de cada clave se reparten por igual. El tráfico real no: una clave cuyas llamadas llegan todas desde una región solo consigue la parte de esa región. Los limitadores globales reales mueven las partes hacia donde está el tráfico, o hacen que cada región sincronice sus cuentas con las demás más o menos cada segundo, aceptando un pequeño exceso entre sincronizaciones. Un limitador real también suele mantener un límite local de reserva cuando su almacén no está, en lugar de ninguno. El simulador no modela la sincronización, el movimiento de partes ni la reserva: las cuentas de una tarjeta de limitador son solo suyas.

## Para probar

- Pon los dos límites en 500 y ejecuta la prueba oculta. Después prueba 330 y 400, y mira cuándo empiezan los rechazos del proveedor.
- Pon el límite en 180 y ejecuta un día normal. ¿Las llamadas de qué cliente se rechazan?
- Conecta los clientes de Europa al limitador de us-east y borra el de eu-west. Compara el p95 con el de la referencia.
