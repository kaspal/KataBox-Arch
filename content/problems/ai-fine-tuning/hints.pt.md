## 1

Comece pela linha do tempo do treino. Uma tarefa tem 200 segundos-GPU, até cerca de 1,5 vez isso com ruído, e o prazo é de 450 s. De quantas GPUs você precisa para que nenhuma tarefa espere outra? Depois: se toda tarefa é interrompida aos 180 s e precisa começar do zero, quando a última pode terminar?

## 2

No teste oculto, a região fica sem nenhuma GPU spot por um tempo: todas as GPUs spot vão embora, não importa quantas você tenha. Capacidade spot de reserva, o seguro de sempre, não ajuda quando o grupo inteiro some. Duas saídas: GPUs que ninguém pode tomar de volta (olhe a conta) ou trabalho que não é jogado fora. "Checkpoints" mantêm a última marca de 10% de cada tarefa, então uma tarefa interrompida tarde refaz pouco.

## 3

Um card de Batch Compute Apache Spark no Amazon EMR com os valores padrão (4 nós) para a preparação de dados, conectado com Query a um NoSQL Store DynamoDB e a um card de Object Storage Amazon S3. Um card de Batch Compute SageMaker Training com 40 instâncias, "Parcela spot" em 100% e "Checkpoints" ligado, conectado com Query ao card do S3 e a um SQL Database PostgreSQL para o registro de modelos.
