## 1

Duas coisas diferentes podem dar errado aqui. Quando um nó de broker reinicia, para onde vão os dispositivos dele, e com que rapidez os outros conseguem deixá-los entrar? E quando um dispositivo leva segundos para confirmar um comando, quem está esperando por ele?

## 2

Um card de broker é o que reinicia, então o tamanho dele é o tamanho da tempestade: todo dispositivo nele se reconecta de uma vez, a menos que os dispositivos espalhem suas novas tentativas. Os outros aceitam 10.000 novas conexões por segundo por instância; espalhe as reconexões por uma janela longa o bastante para isso, e mantenha espaço para os dispositivos de um card inteiro. Para os comandos, registre o comando, responda ao celular, e deixe uma fila e workers esperarem pelo dispositivo: um slot de worker que espera uma confirmação é barato, um slot de API pelo qual o celular está esperando não é.

## 3

Use 5 cards de broker EMQX de 1 instância cada (5.000.000 de slots; 4.000.000 com um card fora) e defina o Jitter de reconexão do client Devices como 30 s: 600.000 dispositivos em 30 s são 20.000 por segundo, metade do que 4 instâncias aceitam. As leituras vão para um serviço de ingestão Go e para o InfluxDB. Comandos: um AWS ALB, uma Command API Go que grava no PostgreSQL e publica em uma fila RabbitMQ, e dispatchers Celery (4 instâncias, concorrência de 64) que chamam os dispositivos e marcam o comando como entregue.
