## 1

En un almacén compartido, los paneles de todos los dominios viven y mueren juntos. Si cae durante 30 s de una prueba de 120 s, ¿qué parte de todas las peticiones falla? ¿Y cuando cae sobre él un análisis de 10 GB, cuánto espera cada consulta pequeña que va detrás?

## 2

Dale a cada dominio su propia plataforma: su servicio publica en su propio Stream, su propio conector carga su propio almacén, y sus paneles consultan solo ese almacén. Así una caída tumba los paneles de un solo dominio (alrededor de una cuarta parte de las peticiones, durante 30 s: alrededor del 6 % de la prueba), y los escaneos de cierre de mes de Marketing solo esperan unos detrás de otros. Un almacén compartido de repuesto también aguanta la caída, pero en el cierre de mes los análisis caen sobre todos los almacenes del grupo.

## 3

Para cada dominio, conecta su servicio a un Stream Apache Kafka (6 particiones por defecto), consumido por Kafka Connect con una concurrencia de 8, que carga un almacén Snowflake con 1 instancia; el servicio consulta ese mismo almacén. Pedidos usa 2 App Servers Go, Marketing 2 Microservicios Generic, Logística AWS Lambda, todos detrás de un AWS ALB. Pon el Timeout de los clientes en 60 000 ms.
