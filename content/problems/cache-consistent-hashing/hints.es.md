## 1

Con hash módulo nodos, una clave vive en el nodo `hash(clave) mod 8`. Calcula qué le pasa a ese número para la mayoría de las claves cuando 8 pasa a 9. ¿Adónde van todas esas lecturas en la siguiente petición?

## 2

Cuando un nodo entra o sale, las claves que caen en otro nodo fallan una vez cada una y van a la base de datos. Con hash módulo nodos son unas 8 claves de cada 9; con un anillo de hash, solo las claves del tramo de ese nodo, más o menos 1 de cada 9. Dimensiona la base de datos para la parte del anillo, no para un vaciado completo.

## 3

Pon el reparto de claves de la caché Redis en hashing consistente (anillo), con 16 GB de memoria y un TTL de 3600 s, detrás de 6 Go App Servers y un AWS ALB. Detrás de la caché, un primario PostgreSQL con una réplica (arista Replicate) recibe los fallos y las actualizaciones; la réplica lleva lecturas mientras un nodo que vuelve mueve claves por segunda vez.
