# Chat

## O produto

Você opera um serviço de chat. As pessoas deixam o app aberto a noite toda e enviam mensagens curtas para amigos e grupos. Cada celular mantém uma conexão WebSocket de longa duração com um dos seus servidores gateway. Uma mensagem chega ao gateway de quem a enviou, mas a pessoa a quem ela se destina pode estar conectada a outro. Mesmo assim, ela precisa chegar rápido. Quando uma conversa trava no meio de uma frase, as pessoas percebem na hora.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 4.000 mensagens/s |
| Latência p95 de entrega | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 800 por mês |

Neste problema, as requisições de pub/sub são a maior parte da conta. Leve-as em conta ao planejar.

## O tráfego

- **Enviar uma mensagem** (100%). A mensagem viaja por um WebSocket, passando por um componente de borda, até um gateway, que é um App Server. O gateway publica a mensagem em um broker e não se ocupa mais dela. O gateway que mantém a conexão do destinatário a consome e a entrega. A latência é medida do momento em que a mensagem é enviada até ser entregue, não só até o primeiro gateway aceitá-la.

Toda mensagem segue esse caminho, então aqui não há divisão entre leituras e escritas em que se apoiar. O que importa é como as mensagens passam de um gateway para outro, e o que acontece quando um gateway não está lá.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um gateway cai** e **Pico da noite**. Seu design precisa passar nos três.
