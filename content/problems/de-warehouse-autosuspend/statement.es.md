# Suspensión automática del almacén para ahorrar

## El producto

Una cadena de 400 ferreterías da a los encargados de sus tiendas un dashboard de ventas: las ventas de ayer, el stock que se acaba, la semana frente al año pasado. El dashboard tiene una docena de paneles, y cada panel es una consulta a un Almacén de datos.

Nadie mira el dashboard todo el día. Los encargados lo abren a oleadas: cuando empieza una llamada regional, unos 15 encargados lo abren en medio minuto, y cada panel lanza su consulta. Entre oleadas, nadie consulta el almacén. A fin de mes se suman finanzas y los responsables de zona, y cada oleada trae 3,5 veces las consultas.

Tú eliges el almacén y su tamaño. El dashboard tiene que seguir siendo rápido en cada oleada, fin de mes incluido, y la factura tiene que caber en el presupuesto.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 6 consultas/s durante una oleada (21 a fin de mes) |
| Latencia p95 | 2 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 780 $ al mes |

## El tráfico

- **Un panel del dashboard lanza su consulta** (100 %). La consulta llega al servidor del dashboard (un Servidor de aplicaciones), que la ejecuta en un Almacén de datos. Cada consulta escanea 0,2 GB. Los encargados abren a menudo la misma vista, así que la mitad de las consultas repite una reciente, y la Caché de resultados de un almacén las responde sin escanear.

Cada prueba es media hora de una mañana de trabajo: una oleada de 30 s al principio y otra 15 minutos después, sin consultas entre medias. El coste mensual cuenta el mes como si cada media hora fuera como la prueba.

## El almacén

En la tarjeta de Almacén de datos:

- Las **Instancias** son los clústeres (o nodos) del almacén. Cada una ejecuta **Concurrencia por instancia** = 8 consultas a la vez; las demás esperan en la cola del almacén, y cuando la cola se llena, el almacén las rechaza.
- Una consulta tarda la **Sobrecarga por consulta** (300 ms) más su escaneo a la **Velocidad de escaneo por consulta** (1 GB/s). Las instancias reparten su velocidad de escaneo entre las consultas que corren a la vez: un almacén escanea como mucho instancias × 1 GB/s en total, y una sola consulta nunca más rápido que 1 GB/s. Deja la concurrencia, la velocidad de escaneo y la sobrecarga en sus valores por defecto; para escanear más GB por segundo, añade instancias.
- **Snowflake** cuesta 1460 $ al mes por instancia si funciona todo el tiempo, pero solo se cobra mientras trabaja: tras **Suspensión automática tras** (60 s por defecto) sin consultas, se suspende y deja de cobrar hasta que la siguiente consulta lo despierta. Snowflake cobra al menos un minuto cada vez que se reanuda, así que una suspensión automática de menos de 60 s no ahorra nada en la práctica; el simulador no modela ese mínimo, así que déjala en 60 s o más.
- **Amazon Redshift** (aprovisionado) cuesta 396 $ al mes por nodo y **ClickHouse** (autogestionado), 250 $ al mes por nodo. Los dos funcionan, y cobran, todo el tiempo.

Un Servidor de aplicaciones Go cuesta 70 $ al mes. Los precios son los precios didácticos del registro.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una mañana normal: dos oleadas de carga de dashboards**: el tráfico de arriba.

Hay una prueba más oculta, de la que solo ves el nombre: **Cierre de mes: 3,5 veces las consultas en cada oleada**. Tu diseño tiene que pasar las dos.
