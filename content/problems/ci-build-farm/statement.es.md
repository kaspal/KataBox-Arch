# Granja de builds de CI

## El producto

Llevas la granja de builds de una empresa de unos cientos de ingenieros. Cada push a una pull request lanza un build, y cada merge a la rama main lanza otro. Cada build compila el código y ejecuta los tests en una máquina runner, y un runner trabaja en un build hasta que termina.

Los dos tipos de build importan de forma distinta. Un build de main es lo que se despliega: hasta que termina, nadie puede publicar, y un main roto hay que encontrarlo rápido. Tiene que estar listo en 30 minutos desde el merge. Un build de pull request solo le dice a un desarrollador si su cambio está en verde; le gustaría tenerlo pronto, pero nada espera por él.

La carga no es plana. Por la tarde los builds llegan a un ritmo constante. A las 10 de la mañana todo el mundo se ha tomado el café y sube el trabajo de la tarde anterior, y durante unas dos horas llegan cinco veces más builds.

**Tiempo escalado.** Los builds reales tardan minutos, y el simulador corre durante minutos, así que el tiempo está reducido: **un segundo simulado representa un minuto real**. Un build de unos 5 s aquí es un build real de unos 5 minutos, el límite de 30 s es el plazo de 30 minutos y una prueba de 600 s es una jornada de diez horas.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico (una tarde normal) | 5 builds/s (2,5 de main, 2,5 de pull request) |
| Latencia p95 (main: del merge al build terminado; pull request: hasta que el build entra en la cola) | 30 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 1800 $ al mes |
| Builds perdidos | Ninguno |

## El tráfico

- **Compilar un merge a main** (50 %). Tu host de Git envía un webhook a tu API de CI, que pone el build en un broker. Un runner lo toma y lo compila. El tiempo medido va desde el merge hasta que el build termina.
- **Compilar una pull request** (50 %). El mismo camino. Nadie espera por él: el tiempo medido es solo hasta que el build entra en la cola, así que el límite del p95 lo deciden en la práctica los builds de main. Los builds de pull request están marcados como trabajo masivo, así que una Queue con "Live before bulk (priority)" activado reparte primero todos los builds de main.

Un build dura unos 5 s de mediana, con una cola lenta de unos 20 s en el p99, y mantiene su hueco de runner todo ese tiempo. Dibuja los runners como una tarjeta Worker con "Concurrency per instance" 4 (una máquina runner ejecuta cuatro builds a la vez) y "Service time" 5000 ms; el simulador no te impide subir la concurrencia, así que déjala en 4. Una máquina runner nueva tarda unos 5 minutos en arrancar y registrarse, así que si escalas los runners automáticamente, dale al Autoscaling group un retardo de escalado de al menos 5 s.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico de arriba, durante dos horas (120 s).

Hay una prueba más oculta, de la que solo ves el nombre: **Las 10 de la mañana: todo el mundo hace push**. Tu diseño tiene que superar las dos.
