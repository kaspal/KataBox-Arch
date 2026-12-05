## 1

Durante un despliegue, ¿cuántos trozos distintos piden 3000 nodos? ¿Y cuántas veces se pide cada uno?

## 2

Un trozo se nombra por su digest y nunca cambia, así que la primera copia que alguien descargó sirve para todos los demás. Si las descargas idénticas llegan a la API del registro, esta tiene que cargar con toda la flota. Detenlas antes de que lleguen.

## 3

Pon una CDN (CloudFront, con «Agrupar fallos (protección de estampida)» activado) entre los nodos y el balanceador de carga, y conecta los nodos solo a la CDN. Los trozos de capa se responden en el borde; las consultas de etiquetas y las subidas pasan hasta la API del registro (Go, 2 instancias), S3 y PostgreSQL.
