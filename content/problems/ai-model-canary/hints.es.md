## 1

Un modelo nuevo puede fallar de maneras que nadie probó. Cuando pasa, ¿cuántos de tus usuarios lo ven, y durante cuánto tiempo? Mira los ajustes de despliegue del Microservicio: ¿qué hacen ahora?

## 2

Con los valores por defecto, un despliegue llega a todas las instancias a la vez (Despliegue por etapa al 100 %, Tiempo de observación 0), y nada lo revierte hasta que lo hace una persona. Lleva la versión nueva primero a una parte pequeña de las instancias, espera antes de la siguiente etapa y activa la Reversión automática para que los health checks deshagan una etapa mala. Activar solo la reversión no basta: durante esos primeros segundos, todo el mundo sigue recibiendo el modelo malo. Revisa también las GPU: en el pico hay unas 45 peticiones en curso.

## 3

Un AWS ALB delante de un Microservicio con 2 instancias, Despliegue por etapa al 10 %, Tiempo de observación de 60 s y la Reversión automática activada. Llama a vLLM con 2 instancias y 64 Huecos de lote por GPU.
