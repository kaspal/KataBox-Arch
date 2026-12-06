## 1

Enquanto uma ferramenta demora, o que o Worker está fazendo com o slot dele? E se nada nunca para de esperar, quanto tempo uma tarefa pode levar?

## 2

Um card Worker mantém cerca de (tarefas por segundo) × (segundos por tarefa) slots ocupados ao mesmo tempo. Se o rastreamento leva 40 s por chamada, cada tarefa segura seu slot 40 s a mais, e os slots acabam em segundos. Um Timeout da chamada no Worker limita quanto tempo ele espera por qualquer chamada, e como o rastreamento é opcional, o agente então segue sem ele. As chamadas ao modelo ainda precisam caber dentro desse timeout. Depois conte os slots de novo para um dia com muitos reembolsos: cada reembolso faz o dobro de chamadas ao modelo.

## 3

Um cliente Web envia as tarefas a um App Server Go, que as publica em uma Queue Amazon SQS com Máximo de novas tentativas em 6. Um Worker Celery com 5 Instâncias e o Timeout da chamada em 8.000 ms as consome e chama um card Model Inference Claude API com o Limite de tokens por minuto em 2.000.000.
