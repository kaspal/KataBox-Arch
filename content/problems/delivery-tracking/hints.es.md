## 1

Cada posición sustituye a la anterior, y nadie lee nunca una antigua. ¿Necesitan esos datos una base de datos pensada para guardar cada escritura a salvo durante años? ¿Y qué les pasa a tus App Servers mientras cada escritura espera a esa base de datos?

## 2

Un App Server mantiene su hueco ocupado hasta que responde su escritura. Una escritura en una base de datos tarda milisegundos; una escritura en memoria tarda unos microsegundos. Cuando las escrituras se duplican una noche de lluvia, el almacén lento ocupa todos los huecos. Guarda la última posición en un almacén en memoria, sobrescrita en su sitio, y léela también de ahí. Los gateways de WebSocket ya tienen sitio para todos los clientes: haz las cuentas.

## 3

Pon un AWS ALB delante de 4 Go App Servers que escriban cada posición en una Redis Cache usada como almacén (0,5 GB sobran) y la lean de ahí cuando un cliente abre la pantalla. Manda las conexiones WebSocket de los clientes por el mismo ALB a una tarjeta Socket.IO WebSocket Gateway con sus ajustes por defecto (2 instancias). No hace falta ninguna base de datos SQL.
