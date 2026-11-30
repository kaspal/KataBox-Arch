## 1

Cuenta los huecos de Servidor de aplicaciones que ocupa un mensaje. En un día normal espera unos 0,1 s al clasificador y 1,7 s al modelo. Si el clasificador deja de responder, ¿cuánto tiempo ocupa ahora cada mensaje su hueco, y cuántos mensajes llegan en ese tiempo? ¿Qué les pasa a los usuarios que solo quieren abrir una conversación?

## 2

La regla dice que un mensaje sin comprobar se rechaza, así que un clasificador lento te costará esos mensajes hagas lo que hagas. Lo que sí puedes elegir es lo rápido que se rechazan. Dale a las llamadas del Servidor de aplicaciones un tiempo límite justo por encima de la llamada sana más lenta, y un cortocircuito que deje de llamar a una dependencia que no para de fallar, para que los mensajes rechazados liberen su hueco enseguida.

## 3

Mantén el API Gateway, 2 Servidores de aplicaciones Go, una tarjeta de Inferencia de modelos NVIDIA Triton con Tipo de modelo Clasificador, una tarjeta de API de Claude y una tabla DynamoDB de conversaciones, todo con sus valores por defecto. En el Servidor de aplicaciones pon Tiempo límite de llamada en 3000 ms (una respuesta larga del modelo tarda unos 2,3 s) y Cortocircuito con errores al 50 %.
