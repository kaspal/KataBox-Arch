# Videollamadas (SFU)

## El producto

Llevas un servicio de reuniones por vídeo para empresas de dos continentes. La mayoría de las reuniones son llamadas en grupo pequeñas: una reunión diaria, una revisión de diseño, un panel de entrevista, de tres a diez personas con la cámara encendida. En la hora de más uso de la tarde hay unas 6000 personas en llamadas a la vez, en unas 1500 salas.

Una llamada tiene dos partes. La **señalización** son las cosas pequeñas: entrar en una sala, silenciarse, compartir pantalla. Va por un WebSocket a un servicio de señalización, que guarda el estado de la sala en una base de datos. Los **medios** son el vídeo en sí, que fluye entre los participantes a través de servidores de medios. La gente nota un retraso de medio segundo en una conversación; abandona una llamada que se congela o la expulsa.

Funcionas en dos regiones. La primaria de la base de datos está en una de ellas, con una réplica en la otra.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Señalización | 100 peticiones/s en el pico |
| Latencia p95 | 400 ms o menos, de cámara a pantalla para el vídeo |
| Participantes conectados | 98 % o más en cada segundo |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 3500 $ al mes |

## El tráfico

- **Unirse a una llamada, silenciarse o compartir pantalla** (100 por segundo). El cliente lo envía por un WebSocket (una arista `ws`) a un balanceador de carga, que lo pasa a tus App Servers de señalización. Estos escriben el estado de la sala en la base de datos. Hay unas 1500 salas activas.
- **Participantes que envían y reciben vídeo** (6000 personas en llamadas). Cada participante ocupa un flujo en un servidor de medios al que el cliente llega directamente. Los participantes se reparten entre los servidores de medios que alcanzan, según el hueco que tiene cada servidor. Un participante que no consigue un flujo cuenta como no conectado, y lo vuelve a intentar un segundo después. Si un servidor de medios muere, sus participantes se reconectan a los demás que tengan hueco. Cada participante recibe aproximadamente una actualización de vídeo por segundo, y su retraso se mide de cámara a pantalla.

Una tarjeta Media Server funciona en uno de dos modos:
- **SFU** (unidad de reenvío selectivo): reenvía el vídeo de cada participante a los demás sin volver a codificarlo. De cámara a pantalla tarda unos 0,2 s.
- **Transcode**: decodifica el vídeo y lo vuelve a codificar, como hace una MCU cuando mezcla una llamada en una sola imagen, o un codificador en directo. En el simulador eso cuesta tres segmentos más 1 s de retraso: unos 7 s con los segmentos de 2 s por defecto.

Mantén **Streams per instance** en el valor por defecto de su flavour: es cuántos participantes lleva un servidor de ese producto. Una instancia SFU (LiveKit, mediasoup) lleva 500 por 70 $ al mes. Una instancia que transcodifica (Wowza por 250 $ al mes, AWS Elemental MediaLive por 2190 $) lleva 8.

No hay servicios externos en este problema.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Una tarde de trabajo normal**: el tráfico descrito arriba, en su pico.
- **Una tarjeta de servidor de medios se reinicia durante un despliegue**: la primera tarjeta Media Server del diseño muere a los 20 s y vuelve 30 s después.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Se apaga la región de la base de datos de llamadas** y **Se apaga la otra región**. En cada una se permiten errores de hasta el 10 %, y una disponibilidad de hasta el 92 %, mientras el diseño detecta la región perdida. Tu diseño tiene que superar las cuatro.
