## 1

Conte os GB que o warehouse precisa varrer a cada segundo. 12 consultas por segundo de 0,1 GB cada, menos as poucas que o Cache de resultados responde, dão cerca de 1,1 GB/s, e um cluster varre 1 GB/s, dividido entre as consultas que rodam nele. O que acontece quando chegam quatro vezes mais? E o que uma consulta que varre 60 GB faz com os analistas na fila atrás dela?

## 2

Os clusters multiplicam a taxa de varredura: cada um soma 1 GB/s e 8 slots. Dimensione-os para o pico das 9 da manhã, não para uma hora normal. Uma consulta de exploração varre 60 GB, então em um warehouse compartilhado até uma só delas segura a taxa de varredura inteira por segundos, e uma rajada delas deixa os analistas esperando na fila. Dê aos notebooks um warehouse próprio, com clusters suficientes para acompanhar a exploração: ele se suspende automaticamente, então custa quase nada enquanto ninguém explora.

## 3

Defina o Timeout do Client como 120.000 ms. Ligue o App Server (2 instâncias Go) a um Data Warehouse Snowflake com 5 instâncias, e o Microservice (2 instâncias) a um segundo Data Warehouse Snowflake com 32 instâncias. Mantenha a Concorrência por instância em 8 e o Suspender automaticamente após em 60 s nos dois.
