# Dimensiones lentamente cambiantes

## El producto

Llevas el almacén de datos de una tienda por suscripción con 5 millones de clientes. Los clientes cambian: se mudan, mejoran su plan, pasan a otra región de ventas. El almacén guarda la dimensión de clientes con su historial (una dimensión lentamente cambiante de "tipo 2"): cada cambio cierra la versión actual del cliente y abre una nueva, con el momento en que empezó a valer. Así cada pedido se cuenta con la versión que estaba vigente cuando se hizo, y los ingresos del mes pasado por región no se mueven cuando un cliente se muda hoy.

Hoy, un trabajo recarga cada noche la tabla de clientes entera en el almacén. La dimensión tiene hasta un día de antigüedad, y un cliente que cambió dos veces en un día muestra solo el último cambio. El nuevo pipeline tiene que capturar cada cambio en cuanto se confirma. La API de clientes escribe en PostgreSQL; PostgreSQL publica cada cambio confirmado (captura de cambios) en un stream de Kafka; un procesador de streams (Apache Flink) fusiona cada cambio en la dimensión en Amazon Redshift.

Los analistas ponen dos reglas. Un cambio tiene que estar en la dimensión en 30 s como mucho, porque los paneles de soporte y de fraude la leen. Y cada cambio tiene que abrir exactamente una versión: un cambio fusionado dos veces deja al cliente con dos versiones "actuales", y entonces cada pedido de ese cliente se cuenta dos veces.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 20 cambios de clientes/s |
| Tiempo p95 de la confirmación a la dimensión | 30 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Cambios perdidos | ninguno |
| Cambios fusionados dos veces | ninguno |
| Presupuesto | 4400 $ al mes |

## El tráfico

- **Cambiar un cliente** (100 %). La edición puede pasar por un balanceador de carga, llega a tus servidores de aplicación y se escribe en la Base de datos SQL. La respuesta de la edición sale en la confirmación; después la base de datos publica el cambio por su arco CDC (un arco Publish de la base de datos a un Stream), un Procesador de streams lo fusiona, y se mide hasta que está en el Almacén de datos. Los cambios de un mismo cliente conservan su orden. Hay 5 000 000 de clientes.

Cómo se comportan las tarjetas aquí:

- **Ventana** `none` fusiona cada cambio por separado en cuanto llega. Con `tumbling`, el procesador junta los cambios durante una **Duración de la ventana** y los fusiona todos juntos cuando la ventana se cierra, más el **Retraso de la marca de agua** (5 s por defecto): un lote.
- Una fusión en un nodo de Amazon Redshift tarda unos 300 ms, y cada nodo acepta 8 a la vez (los valores por defecto). Un hueco del procesador espera a que termine su fusión, así que el procesador necesita tantos huecos (**Concurrencia por instancia** × **Instancias**) como fusiones en curso, y un Stream entrega un cambio por partición a la vez, así que sus **Particiones** limitan los huecos que pueden trabajar. Una instancia del Procesador de streams tiene 4 huecos; más se cobran como una máquina más grande, en proporción.
- Un Procesador de streams guarda su progreso en cada **Intervalo de checkpoint** (60 s por defecto). Cuando se cae, se reinicia desde su último checkpoint y vuelve a fusionar cada cambio posterior, salvo que el almacén tenga activadas las **Escrituras idempotentes (dedup)**: una fusión con la posición del cambio en el log de la base de datos como clave, así que fusionar otra vez el mismo cambio no cambia nada.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay dos pruebas más ocultas, y solo ves sus nombres: **Ventas importa una lista del CRM: 5 veces los cambios durante 30 s** y **El trabajo de fusión se cae y se reinicia**. Tu diseño tiene que pasar las tres.
