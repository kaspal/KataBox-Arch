# Pipeline de ajuste fino

## O produto

A sua empresa vende um assistente de suporte para 40 clientes empresariais, e cada cliente recebe o seu próprio adaptador pequeno: um ajuste fino LoRA do modelo base com as conversas de suporte desse cliente. Toda noite um pipeline atualiza os 40 adaptadores. Primeiro, um trabalho de preparação de dados lê as conversas do dia no repositório de conversas, remove dados pessoais, elimina duplicatas, tokeniza e grava um conjunto de treino por cliente no Object Storage. Depois, um trabalho de treino faz o ajuste fino de um adaptador por cliente, uma GPU cada, no Amazon SageMaker Training, lê o seu conjunto de treino e registra o adaptador pronto no registro de modelos. Os assistentes da manhã carregam os adaptadores novos, então o treino precisa terminar a tempo.

As GPUs são a conta. A equipe quer o treino em capacidade spot gerenciada, que custa cerca de um terço do sob demanda. O preço do spot é que a nuvem pode tomá-la de volta, e em uma noite movimentada uma região pode ficar totalmente sem GPUs spot por um tempo.

**Tempo em escala.** A noite real vira minutos no simulador: o tempo é reduzido 36 vezes, então 1 segundo simulado representa 36 segundos reais. Todos os números abaixo estão em tempo simulado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Preparação de dados | 40 tarefas de 30 segundos-executor cada, começando em 0 s |
| Treino | 40 tarefas de 200 segundos-GPU cada, começando em 150 s |
| Prazo | cada trabalho termina em até 450 s após o seu próprio início |
| Erros | 0,1% ou menos |
| Orçamento | US$ 20.000 por mês |

O custo mensal é o que os cards custariam se rodassem o mês inteiro, a mesma regra de todos os outros problemas. Um nó de Batch Compute da variante SageMaker Training é uma instância com GPU (uma máquina da classe ml.g5.xlarge, "Executores por nó" 1) a US$ 1.029 por mês sob demanda; a parcela definida por "Parcela spot" roda em capacidade spot a 35% desse preço, US$ 360,15 por mês em 100%. Um nó de Apache Spark no Amazon EMR custa US$ 175 por mês e roda 4 executores. Os preços são os preços didáticos do registro.

## O tráfego

- **Preparar os dados de treino desta noite** (um trabalho). Começa em 0 s e se divide em 40 tarefas, uma por cliente. Cada tarefa espera um executor livre, fica com ele durante o seu trabalho (cada execução varia um pouco, até cerca de 1,5 vez no pior caso, mais o overhead da tarefa) e depois lê o repositório de conversas (um NoSQL Store) e grava o seu conjunto de treino no Object Storage.
- **Ajustar um adaptador por cliente** (um trabalho). Começa em 150 s e se divide em 40 tarefas de 200 segundos-GPU, uma por cliente (cerca de 2 horas reais em uma GPU). Cada tarefa ocupa uma GPU e depois lê o seu conjunto de treino do Object Storage e grava o registro do adaptador no registro de modelos (um SQL Database). Uma tarefa não pode ser dividida entre várias GPUs.

Quando a nuvem toma capacidade spot de volta, essa parcela dos executores spot do card some até a capacidade voltar, e a mesma parcela das suas tarefas em execução para e começa de novo. Executores sob demanda nunca são tomados de volta. Sem checkpoints, uma tarefa interrompida começa de novo do zero. Com "Checkpoints" ligado, ela recomeça do seu último checkpoint (um a cada 10% da tarefa), salvo no armazenamento do trabalho.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite tranquila**: os dois trabalhos rodam sem interrupções.

Outro teste é oculto, e você vê apenas o nome: **A região fica sem GPUs spot no fim do treino**. O seu design precisa passar nos dois.
