# Agregados que respetan la privacidad

## El producto

Una empresa de patinetes compartidos opera en 150 ciudades europeas. Mientras dura un viaje, cada patinete envía un evento cada 30 segundos: el patinete, la cuenta del usuario, una posición GPS y el nivel de batería. En el pico de la tarde hay unos 30 000 viajes a la vez, unos 1000 eventos por segundo.

La empresa pertenece a un grupo con sede en Estados Unidos. Los analistas del grupo siguen un dashboard de KPI de cada negocio que posee: viajes, minutos e ingresos por ciudad y hora. El grupo guarda esos KPI en un único Almacén de datos de su cuenta de nube en EE. UU., y sus auditores exigen que sigan ahí.

Los eventos son datos personales: un rastro GPS ligado a la cuenta de un usuario. **Los eventos en bruto solo pueden guardarse en regiones de la UE.** El equipo de privacidad de la empresa ha aprobado que los KPI por hora (recuentos y sumas por ciudad y hora, sin ningún usuario en ellos) se manden a EE. UU.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 1000 peticiones/s: 998 eventos de viaje y 2 cargas del dashboard |
| Latencia p95 (un evento de viaje: desde que se envía hasta que está en el lago) | 2 s o menos |
| KPI por hora | el trabajo de resumen termina en 300 s desde que empieza |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Eventos perdidos | ninguno |
| Eventos en bruto guardados fuera de la UE, o KPI guardados fuera de EE. UU. | nunca (0 infracciones de residencia) |
| Presupuesto | 6800 $ al mes |

## El tráfico

- **Un patinete envía un evento de viaje** (99,8 %). La petición puede pasar por un balanceador de carga y llega a tus colectores (Servidores de aplicaciones), que publican el evento (alrededor de 1 KB) en un Stream y responden. Un Procesador de streams lo consume, asigna la posición GPS a una zona de la ciudad y escribe el evento en una Tabla lakehouse, el lago de viajes en bruto. La latencia de un evento dura hasta que está en el lago.
- **Un analista del grupo abre el dashboard de KPI** (0,2 %). La petición llega a un Servidor de aplicaciones que consulta el Almacén de datos de KPI. Cada carga escanea unos 0,2 GB, y la mitad repite una consulta reciente.
- **Resumir la última hora en KPI por ciudad** (un trabajo). Una vez por hora, un trabajo de Cómputo por lotes lee del lago los eventos de la última hora y escribe los KPI de esa hora en el almacén. Se divide en 150 tareas, una por ciudad, 600 segundos-ejecutor en total; las ciudades más grandes tardan unas cuantas veces más que la mediana. Cada tarea lee del lago y luego escribe los KPI de su ciudad en el almacén. En las pruebas el trabajo empieza a los 60 s.

Un hueco del Procesador de streams retiene un evento hasta que termina su escritura en el lago, unos 60 ms. Un Stream entrega un evento por partición cada vez, así que el Stream necesita al menos tantas particiones como huecos ocupados haya. Una instancia de Flink tiene 4 huecos y cuesta 70 $ al mes; las particiones de Kafka no se cobran. Un nodo de Cómputo por lotes tiene 4 ejecutores y cuesta 175 $ al mes.

## Regiones y residencia

Dibuja un marco de Región por cada región de nube que uses, y dale una **Etiqueta de residencia** en su inspector: `eu` para una región de la UE, `us` para la región del grupo en EE. UU. Una llamada de una región a otra tarda unos 70 ms en cada sentido.

Las pruebas comprueban dónde se guardan los datos:

- Cada vez que un Stream acepta un evento de viaje, o un almacén de datos guarda o sirve uno, fuera de una región con la etiqueta `eu`, es una infracción de residencia.
- Cada vez que un almacén de datos sirve el dashboard de KPI fuera de una región con la etiqueta `us`, también es una infracción.
- El resultado del trabajo de resumen no contiene a ningún usuario, así que puede cruzar.

Una tarjeta que no está en ninguna región cuenta como fuera. Los Servidores de aplicaciones, los Procesadores de streams y el Cómputo por lotes solo pasan los datos y aquí no se comprueban; una regla de privacidad real a menudo cubre también dónde se procesan los datos, así que mantén también en la UE el procesamiento de los eventos en bruto.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal, con el resumen de cada hora**: el tráfico de arriba, en el pico, y una ejecución del trabajo de resumen.

Hay una prueba más oculta, de la que solo ves el nombre: **Pico de la tarde: el doble de tráfico durante tres minutos**. Tu diseño tiene que pasar las dos.
