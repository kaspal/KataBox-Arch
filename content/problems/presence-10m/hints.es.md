## 1

Diez millones de conexiones que casi nunca llevan un mensaje: ¿qué se agota antes en una pasarela, su ritmo de mensajes o su memoria? Y cuando una pasarela se reinicia, ¿adónde van sus usuarios, y lo rápido que pueden dejarlos entrar las demás?

## 2

Una conexión inactiva ocupa igualmente unos 20 KB, así que la memoria de una pasarela fija cuántas puede mantener, tanto como su límite de conexiones. Deja margen para perder una tarjeta de pasarela entera. Después mira las reconexiones: las supervivientes solo aceptan un número de conexiones nuevas por segundo. Si todos los usuarios caídos lo vuelven a intentar en el mismo instante, casi todos se rechazan, y vuelven a intentarlo juntos un segundo después. Repártelos en una ventana lo bastante amplia para que las supervivientes den abasto: usuarios caídos ÷ ventana ≤ ritmo de aceptación de las supervivientes.

## 3

Usa 5 tarjetas WebSocket Gateway Phoenix de 3 instancias, cada una con Memoria en 32 GB (1 000 000 de conexiones por instancia): 15 000 000 de huecos, y 12 000 000 sin una tarjeta. Perder una tarjeta tira 2 000 000 de usuarios, y las 12 instancias restantes aceptan 2000 por segundo cada una, 24 000 en total, así que pon la Variación al reconectar (jitter) del Client en 120 s (unos 16 700 por segundo). Detrás: 2 Go App Servers, un almacén Redis, un tema NATS y 3 instancias Celery de notificador con concurrencia 32.
