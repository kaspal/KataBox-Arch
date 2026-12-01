## 1

Una réplica en otra región mantiene el banco en marcha cuando muere la región del primario. Pero en el momento del fallo, ¿está ya en esa réplica todo lo que el primario confirmó? Y cuando la región del primario solo queda aislada, todavía funcionando, ¿quién decide qué lado se queda con el libro mayor?

## 2

Un apunte solo está a salvo cuando otra región lo tiene, así que haz que el primario espere a una réplica antes de confirmar. Con tres regiones y una mayoría (un quórum), puede caer cualquier región y las otras dos siguen confirmando apuntes. Para una partición, el lado que sigue escribiendo tiene que demostrar que es la mayoría: toma un bloqueo de un servicio de coordinación con un miembro en cada región, y deja que la base de datos promueva una réplica en el lado de la mayoría. Una escritura enviada a través del corte espera hasta que alguien se rinde, así que ríndete pronto.

## 3

Tres regiones detrás de Route 53, cada una con un AWS ALB, un Go App Server de 4 instancias con un "Tiempo límite de llamada" de 1000 ms, un servicio de coordinación etcd de 1 instancia (aristas Replicate unen los tres) y un miembro de PostgreSQL (el primario en una región, con aristas Replicate hacia los otros dos). En las tres tarjetas de PostgreSQL pon "El commit espera a" en "Una mayoría (quórum)", "Tiempo de failover" en 5 s y "Conmutación en una partición" en "Automática (riesgo de cerebro dividido)", y activa "Tokens de exclusión (fencing)".
