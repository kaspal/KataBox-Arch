## 1

Un proveedor te limita dos veces: peticiones por minuto y tokens por minuto. Un fragmento es pequeño, unos 265 tokens, pero hay muchísimos. Calcula los dos números para una hora normal y para las 9 de la mañana, y mira con qué límite te encuentras primero.

## 2

A las 9 de la mañana envías 240 fragmentos por segundo, 14 400 por minuto, casi el doble de los 8000 que permite la cuenta, y el pico de la mañana no es una ráfaga que pueda absorber lo de un minuto. El tráfico es constante y alto todo el día, que es justo cuando compensa ejecutar el modelo tú mismo. Dimensiona tus GPU por cuántos fragmentos hay en curso a la vez: fragmentos por segundo × los segundos que tarda cada uno.

## 3

Pon un AWS ALB delante de una tarjeta de Servidor de aplicaciones Go (2 instancias) y llama a una tarjeta NVIDIA Triton con sus 2 Instancias por defecto y Huecos de lote por GPU en 64, con Tipo de modelo "Chat (generación de texto)". A las 9 de la mañana hay unos 80 fragmentos en curso, de 128 huecos de GPU.
