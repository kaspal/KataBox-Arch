## 1

Duas coisas diferentes podem dar errado aqui. O voto de um espectador pode ser registrado duas vezes, e uma rajada de votos pode chegar mais rápido do que você consegue registrá-los. Olhe cada uma separadamente: qual delas um servidor maior resolve, e qual ele não resolve de jeito nenhum?

## 2

"Ler se já votou, depois gravar o voto" deixa uma brecha entre as duas chamadas, e duas cópias do mesmo voto podem escapar as duas por ela. Uma escrita que registra o voto só se ainda não existir voto para aquele espectador e aquela enquete fecha a brecha: a segunda cópia é recusada. Para a rajada, ninguém precisa que seu voto seja registrado em 50 ms: uma fila deixa os votos esperarem alguns segundos e serem registrados em ritmo constante.

## 3

Faça a Voting API (2 instâncias Go atrás de um AWS ALB) publicar os votos em uma fila RabbitMQ, e dê a 10 Celery Workers (Tempo de serviço 5 ms) a tarefa de registrá-los em uma tabela DynamoDB. Na tabela, ligue "Escritas condicionais (verificar e gravar em um passo)" e dê a ela 16 partições, para que acompanhe os Workers enquanto eles esvaziam a rajada. A Voting API lê os totais da mesma tabela.
