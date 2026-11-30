## 1

Cuenta lo que pueden hacer dos GPU. Un lote lleno de 64 escribe cada imagen a 40 tokens por segundo, así que una GPU hace como mucho 64 × 40 ÷ 400 = 6,4 imágenes por segundo. ¿Cuántas imágenes por segundo llegan en una avalancha del plan gratuito? ¿Dónde esperan las que sobran, y quién espera detrás de ellas?

## 2

No puedes pagar suficientes GPU para la avalancha, y no te hacen falta: los usuarios gratuitos aceptan esperar. Lo que necesitas es que un trabajo de pago nunca espere detrás de uno gratuito. Una cola que reparte primero los trabajos no marcados como masivos lo consigue, pero solo si los trabajos esperan en la cola. Si los Workers toman más trabajos que huecos tienen las GPU, los que sobran esperan en la GPU por orden de llegada, donde no hay prioridad.

## 3

Un Servidor de aplicaciones Go publica en una Cola RabbitMQ con "Primero lo urgente (prioridad)" activado. Workers Celery (2 instancias, Concurrencia por instancia 64: 128 huecos) llaman a una tarjeta NVIDIA Triton con 2 Instancias, Huecos de lote por GPU 64 (128 huecos) y Tipo de modelo "Chat (generación de texto)".
