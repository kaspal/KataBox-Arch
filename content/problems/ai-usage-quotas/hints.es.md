## 1

Veinte clientes comparten una cuenta con el proveedor. Si uno de ellos envía sesenta veces su tráfico habitual, ¿de quién son las llamadas que reciben los 429 del proveedor? ¿Y cuando un registro de uso no puede llegar al almacén, dónde espera?

## 2

Mantén a cada cliente dentro de su plan antes de que sus llamadas lleguen al proveedor: un Limitador de tasa guarda un bucket por clave de API, así que el bucle de un cliente vacía solo su propio bucket. Haz que cuente tokens, y convierte 60 000 tokens por minuto en tokens por segundo. Comprueba que diecinueve clientes normales más uno en su cuota se quedan por debajo de 1 000 000 de tokens por minuto. Para los registros de uso, elige un broker que guarde un registro hasta que el almacén lo acepte.

## 3

Aplicaciones de los clientes (Tiempo límite 30 000 ms) → API Gateway LiteLLM → Limitador de tasa (Token bucket en Redis) con la Cuenta en Tokens, un Límite de 1000 tokens por segundo y una Ráfaga de 15 000 tokens → Servidor de aplicaciones Go → API de Claude. El Servidor de aplicaciones también publica cada registro de uso en un Stream de Apache Kafka; un Worker de Celery lo consume y lo escribe en un Almacén de datos ClickHouse.
