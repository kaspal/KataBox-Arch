# Solución comentada

## Adónde va la carga

Aquí las escrituras son fáciles. Llegan unos 1000 lotes por segundo, y Grafana Mimir escribe uno en un cuarto de milisegundo, más o menos: una instancia tiene sitio para muchos más.

Lo que importa son las lecturas, y una lectura de la base de series temporales cuesta 2 ms por cada hora que abarca:
- un panel de 6 horas: 1 ms + 6 × 2 ms ≈ 13 ms;
- un panel de 30 días: 1 ms + 720 × 2 ms ≈ 1,44 s, con una cola lenta.

Una lectura ocupa uno de los 64 huecos de la instancia durante todo su tiempo. En un día normal llegan unos 11 paneles de 30 días por segundo: 11 × 1,44 ≈ 16 huecos ocupados, una cuarta parte de la instancia. La revisión de capacidad multiplica por 6 los paneles de 30 días: unos 66 por segundo, 66 × 1,44 ≈ 95 huecos, más que los 64 que hay. Las escrituras de los agentes necesitan los mismos huecos, así que también hacen cola detrás de los paneles.

Un gráfico de 30 días no necesita los puntos en bruto. Dibuja un valor por minuto, 43 200 valores por serie, mientras que los datos en bruto tienen seis veces más puntos y la base de datos recorre cada hora de ellos. Sumar los puntos una vez, según llegan, convierte cada lectura de panel en una lectura de filas que ya están sumadas.

## El diseño de referencia

Un balanceador de carga NGINX manda todas las peticiones a los Servidores de aplicaciones Go (2 instancias). Los Servidores de aplicaciones publican cada lote en un Stream Apache Kafka con 16 particiones. Apache Flink, 4 instancias con los 4 huecos por defecto cada una (16 huecos), lo consume y, para cada lote, escribe los puntos en bruto en Grafana Mimir y los suma a la fila del agregado de su minuto en PostgreSQL. Los Servidores de aplicaciones leen todos los paneles, de 6 horas y de 30 días, de los agregados de PostgreSQL; solo Flink escribe en Mimir.

Cuesta unos 1042 $ al mes: 280 $ de Flink, 260 $ de PostgreSQL, 184 $ de Mimir, 153 $ de Kafka, 140 $ de los Servidores de aplicaciones y 25 $ del balanceador.

«Un día normal» tiene un p95 de unos 31 ms, sin errores y sin nada perdido. Flink está ocupado un 64 % más o menos, PostgreSQL un 7 %. «Revisión de capacidad: todo el mundo abre los paneles de 30 días» da los mismos números: un panel de 30 días es ahora unos pocos milisegundos de PostgreSQL, como uno de 6 horas, así que seis veces más apenas se notan.

¿Por qué 16 particiones y 16 huecos de Flink? Cada lote ocupa su hueco unos 10 ms (las dos escrituras y los saltos entre ellas), así que unos 1000 por segundo necesitan unos 10 lotes en curso. El Stream entrega un lote por partición a la vez, así que las particiones limitan ese número igual que los huecos. Con los valores por defecto (6 particiones, 2 instancias de Flink), la tubería se queda atrás en un día normal y los lotes esperan en el Stream: el p95 llega a unos 35,9 s. 4 instancias de Flink con 6 particiones no mejoran nada (35,9 s), y 16 particiones con 2 instancias siguen llegando a unos 16,3 s. Tienen que crecer los dos.

Los paneles de 6 horas también leen los agregados. Podrían leer los puntos en bruto sin problema (13 ms), pero una llamada va a todos los almacenes a los que el Servidor de aplicaciones está conectado para ese paso, así que conectarlo también a Mimir devolvería a los puntos en bruto la mitad de los paneles de 30 días. Los puntos en bruto se quedan en Mimir para las reglas de alerta y para ampliar un minuto concreto, cosas que este problema no simula.

Para el reto de coste, un diseño de prueba cuesta unos 832 $, el 80 % de la referencia: un Servidor de aplicaciones, 3 instancias de Flink (12 huecos, suficientes para los 10 en curso) y Aurora PostgreSQL (190 $) en vez de PostgreSQL.

## Por qué falla el primer intento

Un primer intento habitual lo manda todo a la base de series temporales: los Servidores de aplicaciones escriben cada lote en Mimir y leen todos los paneles de ella. Cuesta unos 349 $ y supera «Un día normal»: el p95 es de unos 26 ms, con un 0,026 % de errores, y Mimir está ocupado un 33 % más o menos. Los paneles de 30 días son solo el 1 % del tráfico, así que su 1,4 s queda por encima del p95.

La revisión de capacidad lo rompe. Unos 95 huecos de paneles de 30 días se encuentran con 64 huecos, la cola se llena, y la base de datos rechaza lo que no cabe. Los Servidores de aplicaciones, cada uno esperando una lectura lenta, también se llenan (ocupados un 99 %). Falla un 40,6 % de las peticiones, entre ellas envíos de los agentes, con un p95 de unos 2,5 s. Los paneles de un equipo se han llevado por delante la monitorización de todos los servidores.

Más instancias de Mimir aguantarían los paneles un tiempo, pero cada instancia nueva paga por recorrer otra vez un mes de puntos en bruto en cada panel, y la próxima revisión trae más paneles. La idea es esta: calcula de antemano lo que necesitan las lecturas de rango largo. Guarda los puntos en bruto para el detalle reciente, escribe agregados por minuto según llegan los datos, y lee los agregados para todo lo que pase de unas pocas horas.

## Lo que el simulador deja fuera

Aquí no se usan las ventanas de Flink. Un trabajo de agregados real agrupa los puntos en ventanas de un minuto y escribe una fila por serie y minuto cuando la ventana se cierra; en el simulador, un trabajo con ventanas manda cada registro a sus destinos al cerrar, todos a la vez, lo que convertiría cada minuto en una ráfaga de decenas de miles de escrituras. Aquí, en cambio, el trabajo suma cada lote a la fila de su minuto según llega (un agregado incremental). Escribe tantas filas como lotes, lo que exagera las escrituras de agregados, y aun así PostgreSQL tiene sitio para ellas. La lectura de agregados es una fila por minuto, y su tamaño no cambia aquí el tiempo del almacén. La retención no se simula: los sistemas reales guardan los puntos en bruto días o semanas y los agregados meses o años, que es la otra mitad de la razón de ser de los agregados. Grafana Mimir y otras bases de series temporales pueden reducir la resolución por su cuenta (el compactador o las reglas de grabación); el simulador no tiene ese ajuste, así que los agregados viven en un almacén aparte.

## Cosas que probar

- Conecta el Servidor de aplicaciones de la referencia para que lea de Mimir además de PostgreSQL, y ejecuta la revisión. Mira cómo los paneles se reparten entre los dos almacenes.
- Vuelve a poner Kafka en 6 particiones y ejecuta «Un día normal». Compara el p95 con el objetivo de 500 ms, y mira la cola del Stream.
- En el primer intento, dale a Mimir 2 instancias y vuelve a ejecutar la revisión.
