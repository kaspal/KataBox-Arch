# Treino com GPUs spot (checkpoints)

## O produto

A sua empresa dá a cada um dos seus 60 maiores clientes um modelo treinado com os dados do próprio cliente: uma previsão de demanda, retreinada toda noite com as novas vendas do dia. Cada modelo treina em uma GPU por cerca de 4 horas. Os modelos novos precisam estar prontos às 6 da manhã, quando os planejadores dos clientes entram no sistema. As GPUs são a conta inteira, e o financeiro definiu um orçamento que GPUs sob demanda sozinhas não conseguem cumprir. GPUs spot custam cerca de um terço, mas a nuvem pode tomá-las de volta a qualquer momento, e em algumas noites não sobra nenhuma para pegar.

**Tempo em escala.** O simulador roda cerca de 23 minutos, então o tempo é reduzido: um segundo simulado representa 30 segundos reais. Uma execução de treino de cerca de 500 segundos-GPU aqui representa cerca de 4 horas-GPU, e o prazo de 1.300 s representa uma noite de cerca de 11 horas.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Todos os modelos treinados | em até 1.300 s após o início do trabalho |
| Orçamento | US$ 38.000 por mês |

## O tráfego

- **Retreinar o modelo de cada cliente esta noite**. Um trabalho começa no segundo 0: 60 execuções de treino, uma por cliente, cada uma precisando de cerca de 500 segundos-GPU (o tempo de uma execução varia um pouco de noite para noite, e algumas levam até cerca de 1,8 vez mais). Cada execução lê os dados do seu cliente no Object Storage e grava o novo modelo de volta. Uma execução ocupa uma GPU do início ao fim; execuções esperando uma GPU ficam na fila.

Desenhe o cluster como um card de Batch Compute da variante SageMaker Training, conectado a um bucket Amazon S3. Cada instância é uma GPU (uma ml.g5.xlarge, "Executores por nó" 1) e custa US$ 1.029 por mês sob demanda. "Parcela spot" coloca essa porcentagem das instâncias em GPUs spot, que custam 35% do preço sob demanda. Quando a nuvem toma uma GPU spot de volta, a execução nela recomeça na próxima GPU livre: do início ou, com "Checkpoints" ligado, do seu último checkpoint salvo (um a cada 10% da execução). O simulador também deixaria um card de Spark rodar este trabalho nos seus executores de CPU; uma execução de treino real precisa de uma GPU, então mantenha a variante SageMaker Training.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite tranquila**: o trabalho acima, sem nenhuma GPU spot tomada de volta.

Outros dois testes são ocultos, e você vê apenas os nomes: **Tomam de volta metade das GPUs spot no começo da noite** e **As GPUs spot acabam pelo resto da noite**. O seu design precisa passar nos três.
