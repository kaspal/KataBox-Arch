## 1

Conte as ondas. Uma execução leva cerca de 500 s, e uma lenta quase 900 s. De quantas GPUs você precisa para que todas as execuções comecem de uma vez, e quantas GPUs sob demanda o orçamento paga? Depois pergunte o que acontece com uma execução que está 80% pronta quando a sua GPU spot é tomada de volta.

## 2

Sem checkpoints, toda execução em uma GPU spot retomada perde tudo o que fez e precisa recomeçar do zero tarde da noite. Com checkpoints ela perde no máximo um décimo. Mas checkpoints não ajudam se não sobra nenhuma GPU onde retomar: quando o spot acaba, só as suas GPUs sob demanda continuam trabalhando. Mantenha o suficiente delas para terminar o trecho final das execuções retomadas antes do prazo, e coloque o resto em spot.

## 3

Use um card de SageMaker Training com 60 instâncias, "Parcela spot" em 75% e "Checkpoints" ligado, conectado a um bucket Amazon S3. São 15 GPUs sob demanda e 45 GPUs spot.
