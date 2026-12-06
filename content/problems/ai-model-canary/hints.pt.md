## 1

Um modelo novo pode falhar de jeitos que ninguém testou. Quando isso acontece, quantos dos seus usuários veem, e por quanto tempo? Olhe as configurações de deploy do Microservice: o que elas fazem hoje?

## 2

Com os padrões, um deploy chega a todas as instâncias de uma vez (Rollout por etapa 100%, Tempo de observação 0), e nada o reverte até uma pessoa fazer isso. Mande o novo build primeiro para uma pequena parcela das instâncias, espere antes da próxima etapa e ligue o Rollback automático para que as verificações de saúde desfaçam uma etapa ruim. Ligar só o rollback não basta: nesses primeiros segundos, todo mundo ainda recebe o modelo ruim. Confira também as GPUs: cerca de 45 requisições estão em andamento no pico.

## 3

Um AWS ALB na frente de um Microservice com 2 instâncias, Rollout por etapa 10%, Tempo de observação 60 s e Rollback automático ligado. Ele chama o vLLM com 2 instâncias e 64 Slots de lote por GPU.
