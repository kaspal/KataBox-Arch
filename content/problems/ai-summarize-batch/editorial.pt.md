# Solução comentada

## Para onde vai a carga

Cada documento tem cerca de 600 tokens de entrada e 100 de saída, então cerca de 700 tokens por chamada. A fila acumulada desta noite tem 450 documentos: cerca de 315.000 tokens. A sua conta permite 400.000 tokens por minuto em tempo real, e o limite começa com a cota de um minuto inteiro, então a fila acumulada desta noite cabe nele com folga. O limite de requisições (4.000 por minuto) nunca é o problema aqui; com 700 tokens por chamada, o limite de tokens se esgota primeiro.

Três vezes a fila acumulada são 1.350 documentos, cerca de 945.000 tokens. Os primeiros 400.000 passam de uma vez; o resto vai entrando aos poucos a 400.000 por minuto, cerca de 9,5 documentos por segundo, então os últimos documentos esperam cerca de 80 segundos a mais. O prazo é de 45 segundos. Nenhuma quantidade de Workers muda isso: o limite está do lado do provedor.

O outro teto são os seus próprios Workers. Uma chamada leva cerca de 2,2 segundos (1.100 ms até o primeiro token, 120 ms para ler o prompt, cerca de 1 s para escrever 100 tokens a 100 tokens por segundo). 2 instâncias Celery com concorrência de 64 seguram 128 chamadas ao mesmo tempo, cerca de 58 documentos por segundo, mais que os 45 por segundo do maior teste.

## O design de referência

Um Scheduler Airflow publica cada documento em uma Queue Amazon SQS (Máximo de novas tentativas 10), ligada a uma Dead-Letter Queue. 2 Workers Celery com concorrência de 64 consomem dela e chamam um cartão Model Inference Claude API com o "Modo da API" em "Lote (mais barato, mais lento)". No modo em lote o preço do token cai pela metade, e os limites por minuto não se aplicam. Isso custa cerca de US$ 12.564 por mês: cerca de US$ 12.391 de tokens, US$ 140 pelos Workers, US$ 20 pelo Scheduler e US$ 13 pela Queue. A fila acumulada desta noite tem um p95 de cerca de 3,2 s da entrada na fila até o resumo, sem erros e sem nada perdido.

"Três vezes a fila acumulada" coloca 45 documentos por segundo na fila por 30 segundos. Sem limite por minuto, os Workers os pegam tão rápido quanto chegam (cerca de 100 chamadas ao mesmo tempo, de 128), e o p95 se mantém em cerca de 3,5 s.

"O provedor do modelo fica lento" acrescenta 3 segundos a cada chamada ao modelo nos primeiros 90 segundos, com a fila acumulada normal. Uma chamada agora leva cerca de 5,2 segundos, então 15 documentos por segundo precisam de cerca de 78 chamadas ao mesmo tempo, ainda abaixo de 128. O p95 fica em cerca de 6,4 s, sem erros.

Para o desafio de custo não há meta: a busca não encontrou nada mais barato que a referência por uma margem útil (a sua melhor prova custou 100% dela). Quase toda a conta é de tokens, e o modo em lote já os cortou pela metade.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com o modelo em tempo real, o padrão do cartão. Custa cerca de US$ 24.955 por mês, o dobro em tokens, e passa em "A fila acumulada desta noite" com o mesmo p95 de cerca de 3,2 s, porque 315.000 tokens cabem na cota do primeiro minuto. Também passa em "O provedor do modelo fica lento" (p95 de cerca de 6,4 s): um provedor mais lento não gasta mais tokens.

"Três vezes a fila acumulada" a quebra. Quando os tokens do primeiro minuto acabam, as chamadas voltam com um HTTP 429. Uma chamada recusada faz a mensagem falhar, e a Queue a tenta de novo depois de um backoff, enquanto novos documentos continuam chegando. Os documentos esperam atrás do limite de tokens, e o p95 passa de um minuto, contra um prazo de 45 segundos. Os Workers ficam cerca de 7% ocupados em uma noite normal: eles não são o gargalo. Com o mesmo design e o limite de tokens removido, o teste passa, o que mostra que o limite é a causa. Menos novas tentativas também não salvam: com o "Máximo de novas tentativas" da Queue em 3, cerca de 371 documentos desistem e vão para a Dead-Letter Queue, e o teste falha por causa deles, porque nenhum foi resumido.

A lição é esta: quando ninguém espera por uma resposta, a API em tempo real vende uma velocidade de que você não precisa, a preço cheio, com um limite por minuto por cima. Trabalho com prazo vai pela API em lote: metade do preço do token e nenhum limite por minuto, e aí o único teto é a capacidade de Workers que você mesmo dimensiona.

## O que o simulador deixa de fora

Uma API em lote real não responde em segundos: você envia um lote, e os resultados voltam depois, dentro de uma janela definida pelo provedor. Neste simulador uma chamada em lote leva o mesmo tempo que uma em tempo real: a sua janela de entrega não é simulada como tempo (o simulador só recusa chamadas em lote para trabalho pelo qual alguém está esperando, e esta fila acumulada está marcada como trabalho que pode esperar), e é por isso que o prazo reduzido de 45 segundos funciona. Em um job real, confira se a janela de lote do provedor cabe no seu prazo. As APIs em lote também têm limites próprios (quantas requisições um lote ou uma fila pode guardar), que não são simulados. O simulador não impede que você aumente o "Limite de tokens por minuto" no cartão; um provedor real impede. A qualidade dos resumos não é medida de forma alguma. Descontos de prompt caching, cabeçalhos Retry-After e o custo de guardar os resumos não são simulados, e o custo mensal é o ritmo da execução mantido por um mês, não a conta de um job noturno.

## Coisas para experimentar

- Mude o modelo para "Tempo real" e rode "Três vezes a fila acumulada". Veja quando os 429 começam, e compare com 400.000 tokens por minuto.
- Em tempo real, dobre a concorrência dos Workers e rode de novo. Mais slots só mandam mais chamadas contra o mesmo limite.
- No modo em lote, reduza os Workers para 1 instância com concorrência de 32 e rode "O provedor do modelo fica lento". Compare as chamadas em andamento com documentos por segundo × segundos por chamada.
