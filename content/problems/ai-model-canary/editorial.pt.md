# Solução comentada

## Para onde vai a carga

Cada requisição é uma chamada ao modelo. No vLLM uma chamada leva cerca de 200 ms para começar, lê o prompt a cerca de 5.000 tokens por segundo (80 ms para 400 tokens) e escreve cerca de 30 tokens a até 80 tokens por segundo, mais devagar quando a GPU está ocupada: cerca de 0,7 s para um e-mail típico, 1,2 s para um longo. A 60 requisições por segundo, cerca de 45 estão em andamento. Com os 16 Slots de lote por GPU padrão, 2 instâncias têm 32 slots: poucos demais. Com 32 slots por GPU, as GPUs ficaram 98% ocupadas em um dia normal e o p95 ficou em cerca de 3,4 s.

Os dois testes ocultos fazem o deploy de um novo build do Microservice aos 20 segundos, e uma pessoa o reverte à mão 60 segundos depois:

- **"O modelo novo quebra o formato de saída"**: metade das respostas da versão nova não são três respostas bem formadas, e o serviço retorna um erro para elas. O teste permite 0,5% de erros.
- **"O modelo novo é muito mais lento"**: a versão nova responde corretamente, mas leva 1,5 s a mais por requisição. O teste mantém o limite de 2.000 ms de p95.

## O design de referência

Um AWS ALB envia as requisições ao Reply model service, um Microservice com 2 instâncias. Ele chama um card Model Inference vLLM com 2 instâncias, Tipo de modelo Chat e Slots de lote por GPU aumentados de 16 para 64. Três configurações de deploy mudam no Microservice:

- **Rollout por etapa 10%**: um novo build chega primeiro a um décimo das instâncias do serviço, portanto a um décimo das requisições.
- **Tempo de observação 60 s**: cada etapa roda por um minuto antes da próxima. Isso só precisa ser mais longo que o tempo de que as verificações de saúde precisam para perceber uma etapa ruim (2 s aqui; uma análise canário real compara taxas de erro e latência por minutos). Com um Tempo de observação de 0, o build vai para todas as instâncias de uma vez, diga o que disser a parcela do rollout.
- **Rollback automático ligado**: as verificações de saúde percebem a etapa ruim 2 segundos depois que ela começa e a revertem.

Ele custa cerca de US$ 1.633 por mês: US$ 1.468 pelas duas GPUs, US$ 140 pelo serviço e US$ 25 pelo ALB. Em um dia normal as GPUs ficam cerca de 37% ocupadas, o p95 fica em cerca de 1.264 ms e não há erros.

Quando o modelo novo quebra o formato, ele chega a 10% das requisições por cerca de 2 segundos, e metade delas falha: cerca de 0,11% de erros na execução, contra um limite de 0,5%. Quando o modelo novo é lento, os mesmos 10% ficam lentos por 2 segundos, e o p95 não se mexe: cerca de 1.264 ms, sem erros.

Cada configuração importa por si só. Medido no mesmo design:

- Só o rollback automático (tudo de uma vez, revertido depois de 2 s): cerca de 0,95% de erros no teste de formato. Nesses 2 segundos, todo usuário recebe o modelo ruim.
- Só as etapas (10% por etapa, 60 s de observação, sem rollback automático): o build ruim fica em 10% das requisições durante o minuto inteiro, até o rollback à mão. Cerca de 3,5% de erros no teste de formato, e um p95 de cerca de 2.158 ms no teste de lentidão.
- Uma primeira etapa maior (25%, 60 s de observação, rollback automático) ainda passa, com cerca de 0,24% de erros: o tamanho da primeira etapa define quantos usuários veem um modelo ruim.

Para o desafio de custo, a busca de prova não encontrou nada abaixo de 96% do custo da referência (US$ 1.563): as duas GPUs são necessárias para a carga do dia normal, e as configurações de rollout são grátis. Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

A primeira tentativa tem os mesmos cards e as mesmas GPUs, com as configurações de deploy padrão do Microservice: Rollout por etapa 100%, Tempo de observação 0, sem rollback automático. Um dia normal passa exatamente como a referência.

Quando o modelo novo quebra o formato, todas as instâncias o rodam do segundo 20 até o rollback à mão no segundo 80: cerca de 33,7% de todas as requisições falham. Quando o modelo novo é lento, toda requisição leva 1,5 s a mais durante esse minuto. Cada uma segura um slot do serviço por mais tempo, os slots do serviço enchem (82% ocupados na execução) e requisições são descartadas: cerca de 8,0% de erros, com um p95 de cerca de 4.860 ms.

A questão é esta: um modelo novo é um deploy como qualquer outro, e é mais provável que ele falhe de um jeito que os testes não pegaram do que uma mudança de código. Exponha-o primeiro a poucos usuários, e deixe o sistema, não uma pessoa, desfazê-lo.

## O que o simulador deixa de fora

As respostas do modelo novo não são avaliadas: um modelo "ruim" aqui é um que retorna erros ou responde devagar. Um canário real também compara a qualidade das respostas (com que frequência os usuários escolhem uma sugestão, com que frequência a verificação de formato rejeita uma resposta), e isso exige minutos ou horas de tráfego, não 2 segundos. No simulador, o rollback automático percebe todo deploy um intervalo de verificação de saúde depois que uma etapa começa, então ele só faz sentido para um deploy que é de fato ruim. Os pesos do modelo fazem parte do build do serviço aqui; na prática eles costumam ser carregados pelos servidores de GPU, e trocá-los leva tempo. Tráfego sombra (enviar cópias das requisições ao modelo novo sem mostrar as respostas dele) não é modelado.

## Coisas para tentar

- Ligue o Rollback automático na primeira tentativa sem mudar as outras duas configurações e execute "O modelo novo quebra o formato de saída".
- Coloque o Tempo de observação da referência em 0 e execute o mesmo teste. De qual configuração a parcela do rollout dependia?
- Desligue o Rollback automático na referência e execute "O modelo novo é muito mais lento". Até onde o build chega antes do rollback à mão?
