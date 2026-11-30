## 1

Si toda la base de datos vive en una región, ¿qué queda cuando esa región se apaga? Y si tiene copias en otro sitio, ¿recibieron los pedidos confirmados en los últimos 50 ms?

## 2

Dale a cada región un miembro de la base de datos, para que se pueda perder una región y las lecturas sigan siendo locales. Después haz que cada commit espere hasta que otra región lo tenga. Comprueba qué les pasa a los commits cuando la única región a la que podían esperar es la que se apagó.

## 3

Pon Route 53 delante de tres regiones, cada una con un AWS ALB, un App Server Go con 2 instancias y un miembro PostgreSQL: el primario en una y réplicas en las otras dos, unidas con enlaces Replicate. Pon `sync` en `quorum` en los tres. Así un commit espera a otra región, unos 140 ms más, y se puede perder cualquier región sin perder un pedido confirmado.
