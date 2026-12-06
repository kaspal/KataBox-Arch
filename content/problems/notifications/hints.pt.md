## 1

Um provedor caiu e uma notificação não consegue ser enviada. O que acontece com ela em seguida, e o que acontece se ela falhar de novo, e de novo?

## 2

Faça novas tentativas das mensagens que falharam com esperas crescentes entre as tentativas, e guarde as que ainda falham em um lugar seguro, uma fila de mensagens mortas (dead-letter queue), para que possam ser reprocessadas depois em vez de se perderem.

## 3

Aumente o máximo de novas tentativas da fila até que as esperas entre as tentativas somem mais que uma queda longa, ligue uma Dead-letter Queue a partir da fila e dê aos Workers bastante slots de envio, com muitas instâncias e alta concorrência, para que um provedor fora do ar não consiga prender todos eles.
