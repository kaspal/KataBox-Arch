# Bot de soporte con paso a una persona

## El producto

El chat de soporte de tu empresa lo responde un bot construido sobre un modelo de lenguaje alojado. La mayoría de las conversaciones terminan ahí. Pero cuando un cliente escribe "quiero hablar con una persona", el bot escribe un resumen breve de la conversación y abre un ticket en el helpdesk donde trabajan tus agentes humanos. Ese helpdesk es un producto SaaS con su propia API: normalmente rápida, a veces lenta, de vez en cuando caída. El cliente debe recibir "Una persona te responderá por correo en menos de una hora" en el acto, haga lo que haga el helpdesk, y no se puede perder ningún ticket.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 10 mensajes/s |
| Latencia p95 | 6000 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Tickets perdidos | ninguno |
| Presupuesto | 72 000 $ al mes |

## El tráfico

- **El bot responde un mensaje de un cliente** (90 %). El mensaje llega a tus Servidores de aplicaciones, que llaman al modelo y devuelven su respuesta.
- **El cliente pide una persona: resumir y abrir un ticket en el helpdesk** (10 %). El Servidor de aplicaciones llama al modelo para escribir el resumen. Después el ticket va a la API del helpdesk, o bien a través de una Cola hacia un Worker que lo abre, o bien desde el propio Servidor de aplicaciones, esperando la respuesta. El tiempo medido es hasta que el cliente recibe la respuesta; con una Cola, es cuando el ticket está en la Cola.

Un mensaje envía unos 600 tokens al modelo (1200 en el p95: la conversación hasta ese momento y las instrucciones) y recibe unos 60 (150 en el p95). Tu tarjeta de Inferencia de modelos es la API de Claude con sus valores por defecto, salvo que los límites de tu cuenta son un Límite de peticiones por minuto de 4000 y un Límite de tokens por minuto de 1 000 000 (el simulador los aplica a cada tarjeta de API de Claude; el Inspector los muestra sin poder cambiarlos).

La API del helpdesk responde en unos 250 ms (1200 ms en el p99) y acepta hasta 15 llamadas por segundo. Puedes dibujarla como una tarjeta de API de terceros con Proveedor "helpdesk", o no dibujarla: las llamadas llegan al proveedor igualmente. Una llamada que falla, agota su tiempo o se rechaza hace fallar la petición que la hizo, salvo que se reintente. El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay dos pruebas ocultas más, y solo ves sus nombres: **La API del helpdesk tarda 20 s por llamada durante un minuto** y **El helpdesk cae durante 45 s**. Tu diseño tiene que superar las tres.
