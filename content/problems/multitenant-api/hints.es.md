## 1

Todos comparten los mismos servidores. ¿Qué impide que un inquilino los use todos, y qué impide que una función lenta haga lo mismo?

## 2

Dos protecciones distintas. Un límite contado por clave de API deja que cada inquilino use su plan y nada más, así que un cliente desbocado recibe 429 en lugar de la capacidad de todos. Dentro del App Server, dale a cada dependencia su propia parte de los huecos, para que las peticiones que esperan a un motor de informes lento no retengan los huecos que necesitan las llamadas a la base de datos.

## 3

Pon un Rate Limiter entre el Load Balancer y el App Server con limit_rps 50 y burst 100, los números del plan: sus cubetas son por clave de API. En el App Server, activa el bulkhead. Con dos dependencias, la base de datos y el motor de informes, cada una recibe la mitad de los huecos, y una exportación que encuentra su mitad llena falla al momento en lugar de quitarles un hueco a todos los demás. Bastan tres instancias de Node.js.
