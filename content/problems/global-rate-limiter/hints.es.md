## 1

Un solo limitador en una región vería todas las llamadas y contaría cada clave con exactitud, pero la mitad de las llamadas cruzarían el océano para llegar a él. Dos limitadores, uno por región, mantienen las llamadas en local. ¿Qué sabe cada uno de lo que ha dejado pasar el otro?

## 2

Cada limitador solo ve las llamadas de su región, así que si los dos permiten a una clave las 500 por segundo completas, una clave que llama desde las dos regiones consigue 1000. Dale en cambio a cada región una parte del límite global, de modo que las partes sumen 500. Comprueba también el otro lado: las llamadas legítimas del cliente más grande tienen que seguir cabiendo en la parte de cada región. Después decide qué debe hacer un limitador cuando su almacén de contadores ya no está.

## 3

Pon un Rate Limiter en cada región, delante de la Lookup API de esa región, con un límite de 250 peticiones por segundo por clave (la mitad de 500, porque el tráfico se reparte por igual) y On failure en Open. El cliente más grande envía unas 195 por segundo en cada región, por debajo de 250. Cada región necesita solo las 2 instancias de Go App Server por defecto.
