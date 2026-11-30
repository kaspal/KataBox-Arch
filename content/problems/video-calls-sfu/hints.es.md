## 1

Divide 6000 participantes entre lo que lleva un servidor de medios. ¿Cuántas instancias de Wowza necesitaría una MCU que transcodifica, y cuánto costarían? ¿Y cuánto son 7 s de retraso en una conversación?

## 2

En una llamada en grupo pequeña nadie necesita una imagen mezclada: cada participante puede recibir los flujos de los demás tal cual. Un servidor que reenvía (una SFU) lleva muchos más participantes por instancia y añade una fracción de segundo. Después piensa en las regiones: cuando una se apaga, todos los participantes tienen que caber en la otra.

## 3

Pon cada mitad en una región: un AWS ALB al que se llega por una arista `ws`, 2 Go App Servers de señalización y una tarjeta Amazon DynamoDB, con las dos tarjetas DynamoDB unidas por una arista Replicate. Conecta los clientes directamente a un LiveKit Media Server en modo SFU en cada región, con 15 instancias cada uno: 7500 flujos, suficientes para todos en cualquiera de las dos regiones sola.
