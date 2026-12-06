# Miniaturas de imagens

## O produto

Você mantém o backend de fotos de um grupo de apps móveis. As pessoas tiram uma foto, tocam em enviar e esperam vê-la na galeria como uma pequena prévia um momento depois. Cada upload é uma foto completa de cerca de 2 MB. Guardar o original é rápido. Gerar as miniaturas não é: um servidor precisa decodificar a imagem inteira e redimensioná-la, e isso leva tempo de verdade. O upload não deve ficar parado esperando esse trabalho, mas o trabalho sempre precisa ser feito. Uma foto que nunca recebe as miniaturas é uma foto quebrada.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 300 uploads/s |
| Latência p95 até concluir | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 14.500 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Há um tipo de requisição.

- **Enviar uma foto** (100%). O upload pode passar por um componente de borda, como um Load Balancer, e depois chega à Upload API, um App Server. Ela escreve o original de 2 MB no armazenamento de objetos e publica um job de miniatura em um broker. Um Worker pega o job, decodifica e redimensiona a foto, e escreve as miniaturas de volta no armazenamento de objetos.

A latência é medida até a conclusão: desde o momento em que o upload chega até as miniaturas estarem guardadas, não só até a Upload API responder. Decodificar e redimensionar uma foto de 2 MB leva cerca de 200 ms de um Worker, e ele segura a vaga durante o job inteiro.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma avalanche de uploads** e **Um worker cai**. O seu design precisa passar nos três.
