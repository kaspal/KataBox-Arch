# Solução comentada

## Para onde vai a carga

Comece pelo preço de uma legenda. Uma foto tem cerca de 1.600 tokens de prompt e sua legenda cerca de 60. Nos preços didáticos (US$ 2 por milhão de tokens de entrada, US$ 10 por milhão de tokens de saída), são cerca de US$ 0,0032 pela imagem e US$ 0,0006 pela legenda: cerca de US$ 0,0038 por foto em tempo real, e a imagem é mais de quatro quintos disso. Uma tarefa de texto tem um prompt curto e uma resposta mais longa; uma tarefa de visão é o contrário, e o prompt não pode ficar mais curto sem deixar a foto menor.

Doze fotos por segundo durante um mês são cerca de 31 milhões de fotos. Em tempo real isso dá cerca de 31 milhões × US$ 0,0038 ≈ US$ 118.000 por mês, contra um orçamento de US$ 80.000. No modo lote o preço do token é a metade: cerca de US$ 59.000.

Os limites do provedor não são o problema aqui: 12 fotos por segundo de cerca de 1.660 tokens são cerca de 1.200.000 tokens por minuto, abaixo dos 4.000.000 da conta, e as 24 por segundo do feriado ainda ficam abaixo.

O limite que você precisa dimensionar são os seus próprios Workers. Uma chamada leva um pouco mais de 2 segundos (1.100 ms até o primeiro token, cerca de 320 ms para ler 1.600 tokens de prompt, cerca de 600 ms para escrever 60 tokens a 100 tokens por segundo), mais a leitura da foto. A 12 fotos por segundo são cerca de 25 a 30 chamadas em andamento, e o dobro durante o feriado.

## O design de referência

Um Airflow Scheduler publica cada foto nova em uma Queue Amazon SQS com "Máximo de novas tentativas" em 10, ligada a uma Dead-Letter Queue. Dois Celery Workers com Concorrência por instância de 32 (64 slots) a consomem. Cada Worker lê a foto do Amazon S3, chama um card Model Inference Claude API com "Modo da API" definido como "Lote (mais barato, mais lento)" e grava a legenda em uma tabela DynamoDB.

Custa cerca de US$ 60.461 por mês, 76% do orçamento: US$ 60.163 de tokens, US$ 140 para os Workers, US$ 90 para leituras no S3, US$ 37 para o SQS, US$ 20 para o Scheduler e US$ 10 para o DynamoDB. Um dia normal tem um p95 de cerca de 2,9 s de entrar na fila até ficar guardada, sem erros e sem nada perdido. Os Workers ficam cerca de 42% ocupados.

Cada prop alterada em relação ao padrão tem um motivo:
- **Modo da API: Lote.** Metade do preço do token, e as fotos ficam marcadas como trabalho que pode esperar. Esta única prop é metade da conta.
- **Concorrência por instância: 32.** O padrão de 8 dá 16 slots para cerca de 27 chamadas em andamento: a Queue cresce a execução inteira, e um dia normal já perde o prazo (p95 de cerca de 62,5 s). Com 16, o dia normal passa, mas o feriado chega a um p95 de cerca de 51,3 s, perto demais de 60. Um slot de Worker passa a maior parte do tempo esperando o modelo, então mais slots por instância não custam nada a mais.
- **Máximo de novas tentativas: 10.** Com o padrão de 3, os backoffs somam alguns segundos, muito menos que uma queda de 30 segundos: as fotos falham em todas as tentativas e caem na Dead-Letter Queue, e o teste de queda reprova por causa delas.

"O dobro de uploads depois de um feriado" dobra as fotos a partir dos 20 segundos, durante 60 segundos. Os Workers ficam cerca de 67% ocupados e o p95 é de cerca de 3,1 s.

"O provedor do modelo cai por 30 s" para o card do modelo dos 20 aos 50 segundos. Toda chamada nessa janela falha, e a Queue tenta cada foto de novo depois de um backoff cada vez mais longo. Com 10 novas tentativas, uma foto ainda está na Queue quando o provedor volta, e é legendada nesse momento. O p95 é de cerca de 38,1 s, abaixo do prazo de 60 segundos, sem erros, nada perdido e nada na dead-letter.

Para o desafio de custo não há meta: a busca não encontrou nada mais barato que a referência por uma margem útil (sua melhor prova custou 100% dela). Os tokens são 99,5% da conta, e o modo lote já os reduziu pela metade.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo pipeline com o modelo em tempo real, o padrão do card. Ela é igualmente rápida (o mesmo p95 de cerca de 2,9 s em um dia normal), nunca encontra um limite de taxa e aguenta a queda com as mesmas novas tentativas. Mas custa cerca de US$ 120.624 por mês, 151% do orçamento, então todo teste fica Acima do orçamento: US$ 120.327 disso são tokens, o dobro da referência.

Nenhuma outra mudança a coloca abaixo. Os Workers, a Queue e os armazenamentos juntos custam cerca de US$ 300; os tokens são todo o resto, e o tráfego define quantos são. Só o preço deles pode mudar.

A questão é esta: quando ninguém espera por uma resposta, o tempo real vende uma velocidade que você não usa, a preço cheio. Trabalho de visão aumenta a diferença, porque toda requisição leva uma imagem inteira como prompt. Marque o trabalho que pode esperar, envie-o pela API de lote e dimensione seus próprios Workers para as chamadas em andamento.

## O que o simulador deixa de fora

Uma API de lote real não responde em segundos: você envia um lote e recebe os resultados depois, dentro de uma janela que o provedor define (muitas vezes até 24 horas). No simulador uma chamada em lote leva o mesmo tempo que uma em tempo real: a janela de entrega não é simulada como tempo, e só trabalho marcado como capaz de esperar pode usar o modo lote. É por isso que o prazo em escala de 60 segundos funciona; em um job real, confira se a janela do provedor cabe no seu prazo. APIs de lote reais também recebem requisições em arquivos com muitas fotos de uma vez, com limites próprios, que não são simulados. Os tokens de imagem têm tamanho fixo aqui; os provedores reais os contam a partir do tamanho da imagem. A qualidade das legendas não é simulada de forma alguma, e o custo mensal é o ritmo da execução mantido por um mês.

## Coisas para testar

- Mude o modelo para "Tempo real" e olhe a conta de tokens. Depois calcule que parcela do preço de uma foto é a imagem.
- Volte a Concorrência por instância dos Workers para 8 e rode "Os uploads de um dia normal". Compare as chamadas em andamento com os slots.
- Defina o "Máximo de novas tentativas" da Queue como 3 e rode o teste de queda. Veja o que chega à Dead-Letter Queue.
