## 1

Há três coisas para dimensionar, e cada uma segura algo por muito tempo: os gateways seguram conexões, os App Servers seguram um slot para cada resposta enquanto ela é transmitida, e as GPUs seguram um slot de lote para cada resposta. Para cada uma, calcule quantos ficam ocupados ao mesmo tempo no pico.

## 2

O tempo até o primeiro token é de cerca de 0,4 s para um prompt típico, 0,6 s para um longo, desde que haja um slot de lote livre. No momento em que todos os slots de uma GPU estão ocupados, as mensagens novas esperam por um, e a espera vai direto para o tempo até o primeiro token. Uma GPU escreve mais tokens com um lote cheio, então dimensionar a frota para escrever os tokens do pico com lotes cheios é exatamente o tamanho em que as mensagens começam a esperar. Dimensione-a para que o pico ainda deixe cerca de metade dos slots livres.

## 3

Um cliente Mobile com Timeout de 60.000 ms se conecta a um card de gateway Phoenix Channels com 2 instâncias e 16 GB de Memória (cerca de 838.000 conexões cada). Atrás dele, um card App Server Go com 4 instâncias e Concorrência por instância de 512. A frota: quatro cards vLLM on GPU de 7 Instâncias cada (28 GPUs), Slots de lote por GPU em 64.
