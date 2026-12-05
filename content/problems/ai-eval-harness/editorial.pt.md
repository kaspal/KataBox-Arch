# Solução comentada

## Para onde vai a carga

Comece pelos tokens. Um caso de fumaça tem cerca de 600 + 150 = 750 tokens, então 4 por segundo são cerca de 4 × 750 × 60 = 180.000 tokens por minuto: menos de um décimo da conta. Um caso da suíte tem cerca de 1.200 + 250 = 1.450 tokens, então a suíte completa a 60 por segundo são cerca de 60 × 1.450 × 60 ≈ 5.200.000 tokens por minuto pelas médias (mais na prática, já que os casos longos puxam a média para cima): mais de duas vezes e meia os 2.000.000 da conta. Em tempo real, o balde da conta, que começa com a cota de um minuto, se esvazia bem antes do fim do primeiro minuto da suíte, e daí em diante recusa chamadas dos dois tipos de avaliação.

Depois, quem espera. Um engenheiro espera por um teste de fumaça, então os casos de fumaça precisam de tempo real. Ninguém espera por um caso isolado da suíte: ele só precisa estar pontuado antes do relatório da manhã. Esse é exatamente o trabalho para o qual a API em lote existe: metade do preço por token, e nenhum limite por minuto.

Então, a capacidade que é sua. Um caso da suíte ocupa um slot de Worker por cerca de 1,1 s até o primeiro token, cerca de 0,24 s para ler 1.200 tokens, cerca de 2,5 s para escrever 250 tokens a 100 tokens por segundo, e cerca de 0,3 s para a escrita no data warehouse: cerca de 4,1 s. A 60 casos por segundo, são cerca de 250 slots ocupados. Em uma noite lenta do provedor, toda chamada leva 2 s a mais, cerca de 6,1 s, então cerca de 370 slots. O data warehouse recebe cerca de 64 escritas por segundo (suíte e fumaça) de cerca de 0,3 s cada: cerca de 19 dos seus slots ocupados, e uma instância ClickHouse tem 8.

## O design de referência

O caminho de fumaça: runners de CI (Timeout 30.000 ms) chamam um App Server Go (2 instâncias), que chama um cartão Claude API em tempo real e grava a pontuação no data warehouse.

O caminho da suíte: um Scheduler Airflow publica cada caso em uma Queue Amazon SQS, ligada a uma Dead-Letter Queue. Workers Celery, 6 instâncias com uma Concorrência por instância de 64 (384 slots), a consomem, chamam um segundo cartão Claude API com "Modo da API" definido como "Lote (mais barato, mais lento)" e gravam a pontuação no data warehouse.

O data warehouse é um ClickHouse com 4 instâncias (32 slots).

No teste visível, custa cerca de US$ 82.243 por mês, 61% do orçamento: US$ 33.162 do cartão em tempo real (os testes de fumaça), US$ 47.482 do cartão em lote (a execução curta da suíte), US$ 1.000 do ClickHouse, US$ 420 dos Workers, US$ 140 do App Server, US$ 20 do Scheduler e US$ 19 da SQS. O p95 fica em cerca de 8,0 s, sem erros.

Cada prop alterada do seu padrão tem um motivo:
- **Dois cartões de modelo.** Os testes de fumaça ficam com a conta em tempo real só para eles, e a suíte nunca toca nela. Um caso da suíte no cartão em lote ignora os limites por minuto; um caso de fumaça ali falharia, porque não está marcado como trabalho que pode esperar.
- **Modo da API: Lote** no cartão da suíte. Nenhum limite por minuto, e metade do preço por token.
- **Workers: 6 instâncias, Concorrência por instância 64.** 384 slots para cerca de 250 ocupados em uma noite normal e cerca de 370 em uma lenta. Um slot de Worker passa a maior parte do tempo esperando o modelo, e até 8 vezes a concorrência padrão não custa nada a mais, então o que você paga são as instâncias. Com 5 instâncias, a noite lenta chega a um p95 de cerca de 33,8 s, e com 4 a cerca de 53,4 s, contra 30 s.
- **Data warehouse: 4 instâncias.** Cerca de 19 slots ocupados de 32. Com 1 instância, as escritas ficam na fila além do que o data warehouse consegue segurar, e a suíte completa falha com cerca de 8,3% de erros. Com 2, a suíte é pontuada, mas o seu p95 chega a cerca de 39,7 s.
- **Timeout dos runners de CI: 30.000 ms.** O job de CI dá 30 s a cada caso; com o padrão de 5 s, as respostas de fumaça mais longas seriam cortadas (cerca de 2,7% de erros no teste visível).

"A suíte noturna completa" executa a suíte a 60 casos por segundo ao lado do tráfego da CI, durante dois minutos. Os Workers ficam cerca de 73% ocupados, o data warehouse cerca de 64%, e o cartão em lote não tem limite para atingir. Os testes de fumaça nem percebem. O p95 fica em cerca de 8,6 s, sem erros e com nada perdido ou enviado à dead-letter.

"A suíte noturna completa em uma noite lenta do provedor" acrescenta 2 s a cada chamada ao modelo, nos dois cartões. Os Workers ficam cerca de 98% ocupados, então alguns casos esperam na Queue por um slot, e o p95 sobe para cerca de 16,6 s, ainda bem abaixo de 30 s. Não há erros.

Para o desafio de custo não há meta: a busca não encontrou nada mais barato que a referência por uma margem útil (a sua melhor prova custou 100% dela). Os tokens são 98% da conta.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum manda os dois tipos de avaliação por um único cartão Claude API em tempo real: o App Server e os Workers chamam ambos esse cartão. Todo o resto é igual à referência. No teste visível, custa cerca de US$ 129.725, 96% do orçamento, porque a execução curta da suíte paga o preço cheio por token. Passa, com o mesmo p95 de cerca de 8,0 s: uma execução da suíte de 6 casos por segundo cabe na conta.

A suíte noturna completa a quebra. O minuto de tokens da conta acaba logo no começo da execução, e o provedor recusa chamadas com 429, dos dois caminhos:
- Os testes de fumaça falham. O teste termina com cerca de 3,3% de erros, e todos eles são casos de fumaça: os testes de fumaça são só cerca de 6% das chamadas, então mais ou menos metade das execuções de CI naquela noite veem falhas que não têm nada a ver com o seu código.
- Os casos da suíte também falham. A Queue faz novas tentativas, mas a conta se recarrega no seu ritmo real, muito abaixo da demanda da suíte, e os casos esgotam as novas tentativas e vão para a dead-letter: casos que nunca foram pontuados.

A noite lenta falha do mesmo jeito, com cerca de 3,5% de erros.

Meias soluções também não passam:
- **Um segundo cartão em tempo real para a suíte** mantém os testes de fumaça seguros, mas a suíte sozinha ainda é mais de duas vezes e meia a conta: os seus casos esgotam as novas tentativas e vão para a dead-letter.
- **Um único cartão em lote para os dois** não tem limite para atingir, mas todo caso de fumaça falha, porque um teste de fumaça não é trabalho que pode esperar: cerca de 40% de erros no teste visível, que são todos os seus casos de fumaça.

A lição é esta: uma conta de provedor compartilhada entre trabalho interativo e trabalho em volume é um recurso que o trabalho em volume vai tomar. Separe-os por quem está esperando. O trabalho em volume que pode esperar vai pela API em lote, pela metade do preço e sem limite por minuto, em uma capacidade que você dimensiona para o prazo dele; o trabalho interativo fica com a conta em tempo real só para ele.

## O que o simulador deixa de fora

Uma API em lote real não responde em segundos: você envia um arquivo de requisições e os resultados voltam dentro de uma janela que o provedor define (muitas vezes até 24 horas), então uma suíte real envia os seus casos em grandes lotes e coleta os resultados, em vez de ocupar um slot de Worker por caso. O simulador não modela essa janela como tempo; ele só recusa chamadas em lote para trabalho que alguém está esperando, e é por isso que o prazo em escala de 30 segundos funciona. Verifique se a janela do provedor cabe no seu relatório da manhã. No simulador, cada cartão de modelo tem o seu próprio balde por minuto; um provedor real conta a conta inteira junta. Pontuar um caso (comparar a resposta com a esperada, ou pedir a um segundo modelo que a avalie) não é simulado, e as próprias pontuações não são medidas. Um carregador real agruparia muitas pontuações em uma única inserção no data warehouse.

## O que experimentar

- Aponte os Workers para o cartão em tempo real e execute a suíte completa. Veja os erros dos testes de fumaça começarem quando o balde da conta se esgota.
- Reduza os Workers para 4 instâncias e execute a noite lenta. Compare os slots ocupados com casos por segundo × segundos por caso.
- Defina o data warehouse com 1 instância e execute a suíte completa. Depois encontre o menor número de instâncias que mantém o p95 abaixo de 30 s.
