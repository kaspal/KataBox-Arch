## 1

Aquí pueden fallar dos cosas distintas. Cuando un nodo del broker se reinicia, ¿adónde van sus dispositivos, y a qué ritmo pueden dejarlos entrar los demás? Y cuando un dispositivo tarda segundos en acusar recibo de una orden, ¿quién lo está esperando?

## 2

Lo que se reinicia es una tarjeta de broker, así que su tamaño es el tamaño de la tormenta: todos sus dispositivos se reconectan a la vez, salvo que repartan sus reintentos. Los demás aceptan 10 000 conexiones nuevas por segundo por instancia; reparte las reconexiones en una ventana lo bastante larga para eso, y guarda sitio para los dispositivos de una tarjeta entera. Para las órdenes, registra la orden, responde al móvil y deja que una cola y unos workers esperen al dispositivo: un hueco de worker que espera un acuse de recibo es barato; un hueco de la API que el móvil está esperando, no.

## 3

Usa 5 tarjetas de broker EMQX de 1 instancia cada una (5 000 000 de huecos; 4 000 000 con una tarjeta caída) y pon el Reconnect jitter del cliente Devices en 30 s: 600 000 dispositivos en 30 s son 20 000 por segundo, la mitad de lo que aceptan 4 instancias. Las lecturas van a un servicio de ingesta en Go y a InfluxDB. Las órdenes: un AWS ALB, una Command API en Go que escribe en PostgreSQL y publica en una Queue RabbitMQ, y despachadores Celery (4 instancias, concurrencia 64) que llaman a los dispositivos y marcan la orden como entregada.
