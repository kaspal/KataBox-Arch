# Solução comentada

## Para onde vai a carga

Os App Servers e o load balancer fazem pouco: repassam cada tecla e esperam. O tempo vai nas GPUs, e o orçamento é apertado.

Em uma GPU ociosa, uma sugestão precisa de 15 ms mais a leitura do prompt a 50.000 tokens por segundo, e depois dos seus tokens a 500 por segundo. Uma requisição típica leva 15 + 800 / 50.000 s = 31 ms até o primeiro token e 10 / 500 s = 20 ms para escrever: cerca de 51 ms. Uma longa (2.000 tokens de código e uma sugestão de 30 tokens) leva 55 + 60 = 115 ms. Isso já consome a maior parte do orçamento de 150 ms, com a GPU sem fazer mais nada.

Agora encha o lote. Com B dos 64 slots ocupados, cada sugestão é escrita a 500 × (1 − 0,5 × B ÷ 64) tokens por segundo. Com o lote cheio, os 60 ms de escrita da sugestão longa viram 120 ms, e a requisição leva 175 ms: acima do orçamento antes de esperar por qualquer coisa. E uma GPU cheia faz a próxima requisição esperar por um slot. Então um design para esse orçamento precisa de GPUs que fiquem bem longe de encher, mesmo no pior momento.

O pico é de 1.500 requisições por segundo, e o horário de pico é de 6.000. Com cerca de 50 ms cada, são cerca de 75 sugestões em andamento no pico e 300 no horário de pico, mais na prática, porque GPUs mais ocupadas escrevem mais devagar. Quatro GPUs têm 256 slots.

A outra alavanca é mandar menos requisições para as GPUs. Um prefixo idêntico recebe a mesma sugestão, e alguns prefixos são digitados com muita frequência. Um Cache Redis de 4 GB guarda cerca de 4 milhões de sugestões de 1 KB; com um TTL de uma hora, ele mantém os prefixos que voltam, e um acerto de cache custa um milissegundo em vez de um slot de GPU. Nessas execuções ele responde cerca de 4 em cada 10 requisições, e no horário de pico assume a sua parte de quatro vezes o tráfego.

## O design de referência

Um Web client com Timeout de 2.000 ms, 2 Novas tentativas, Backoff entre tentativas de 20 ms e o Jitter do backoff em Completo (espera aleatória) envia as teclas para um AWS ALB, que as distribui entre 6 App Servers Go. Eles leem um Cache Redis com 4 GB de Memória e um TTL de 3.600 s. Em uma falha de cache, chamam três cartões vLLM on GPU em sequência, cada um com 2 Instâncias (2 GPUs), os Slots de lote por GPU em 64 e as velocidades do modelo dadas no enunciado: 6 GPUs. Custa cerca de US$ 4.921 por mês: US$ 4.404 pelas 6 GPUs, US$ 420 pelos App Servers, US$ 72 pelo Cache Redis e US$ 25 pelo ALB.

Em um dia normal as GPUs ficam cerca de 15% ocupadas, o p95 fica em cerca de 106 ms e não há erros.

"Um horário de pico: quatro vezes mais digitação" quadruplica o tráfego a partir dos 20 segundos, por um minuto, em uma execução de 90 segundos (um horário de pico real dura uma hora; um minuto basta para qualquer fila aparecer). Com quatro vezes o tráfego, as GPUs ficam cerca de 71% ocupadas e os App Servers cerca de 83%. Nada espera por um slot, e o p95 sobe para cerca de 127 ms, porque cada sugestão é escrita um pouco mais devagar em um lote mais cheio. Não há erros.

"Um cartão de GPU é perdido" para o primeiro cartão vLLM dos 20 segundos até o fim da execução. Quatro GPUs e o cache aguentam o pico normal. Por um momento, até as verificações de saúde descobrirem que o cartão caiu, os App Servers continuam mandando um terço das falhas de cache para ele; essas chamadas falham na hora, e a nova tentativa do editor, depois de uma espera aleatória de até 20 ms, chega a um cartão que funciona. Cerca de 0,04% das requisições falham e o p95 fica em cerca de 109 ms.

Dois cartões de 3 GPUs também passam, pelo mesmo custo (cerca de 0,14% de erros quando um cartão é perdido, e um p95 de cerca de 111 ms).

O cache é a parte mais barata do design e a que mais economiza. Sem ele, as mesmas 6 GPUs falham no horário de pico com cerca de 23% de erros. Oito GPUs sem cache (quatro cartões de 2, cerca de US$ 6.457) ainda falham, com cerca de 1,2% de erros. Nove GPUs sem cache (três cartões de 3) passam em todos os testes, mas custam cerca de US$ 7.191, acima do orçamento de US$ 7.000. Um cache de US$ 72 faz o trabalho de três ou mais GPUs de US$ 734 cada.

Não há desafio de custo para este problema. A busca por um design mais barato que passe em todos os testes não encontrou nada abaixo de 80% do custo da referência: o melhor ficou em 99%. Uma GPU a menos, ou um cache menor, falha no horário de pico.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum manda cada tecla para o modelo. Um cartão vLLM on GPU de 4 Instâncias, com os Slots de lote por GPU em 64 e as velocidades do enunciado, comporta 256 sugestões ao mesmo tempo, mais que as 75 em andamento no pico. Com o mesmo cliente, o ALB e 6 App Servers, e sem cache, custa cerca de US$ 3.381 por mês e passa em "Um dia normal": as GPUs ficam cerca de 38% ocupadas e o p95 fica em cerca de 122 ms, mais lento que a referência porque os lotes estão mais cheios.

No horário de pico, as 4 GPUs recebem 6.000 requisições por segundo. Lotes mais cheios escrevem cada sugestão mais devagar, então cada uma segura o seu slot por mais tempo, então os lotes enchem: as GPUs ficam 100% ocupadas, e as requisições esperam por um slot. Os App Servers, cada um segurando uma requisição enquanto ela espera, enchem e recusam o resto. Durante o minuto de pico quase metade das requisições falha, cerca de 42,8% no teste inteiro, e o p95 fica em cerca de 1.215 ms. O limite são as GPUs, não os App Servers: com 24 App Servers em vez de 6, o horário de pico continua falhando, com mais erros, porque mais requisições chegam às GPUs cheias e esperam lá.

Quando o cartão é perdido, não sobra nada: cada requisição a partir dos 20 segundos falha, cerca de 77,8% do teste.

Outras primeiras tentativas quebram de formas instrutivas:

- Um cache na frente de dois cartões de 2 GPUs (cerca de US$ 3.453) falha no horário de pico com cerca de 15,1% de erros. O cache economiza GPUs; ele não substitui a folga.
- Seis GPUs em um único cartão têm as GPUs da referência e perdem todas de uma vez quando o cartão cai.

A lição é esta: em um orçamento interativo, a folga de uma GPU é latência. Um lote mais cheio é mais lento para cada requisição nele, e um lote cheio forma fila, então dimensione as GPUs para ficarem bem longe de encher no momento mais movimentado, em cartões iguais, para que a perda de um deixe o suficiente. E não gaste uma GPU com uma requisição que um cache pode responder: um prefixo repetido respondido em um milissegundo é ao mesmo tempo a resposta mais rápida e a mais barata.

## O que o simulador deixa de fora

A qualidade das sugestões não é simulada: outro modelo, um lote mais cheio ou uma resposta em cache dão a mesma sugestão, até onde o simulador sabe. O cache de prefixos do próprio vLLM (reaproveitar o trabalho da GPU sobre um prefixo compartilhado dentro do servidor do modelo) e a decodificação especulativa não são simulados; o cache aqui é um Cache Redis separado, de sugestões prontas. Editores reais esperam uma pausa na digitação antes de pedir, e cancelam uma requisição quando a próxima tecla a torna inútil; nada disso é simulado, então cada requisição roda até o fim. A memória da GPU não é simulada: o limite de 64 sugestões ao mesmo tempo em uma GPU vem do enunciado. A desaceleração em um lote é uma linha reta, uma escolha de modelagem. Veja como o simulador enche o cache. Ele começa aquecido, como depois de uma hora de tráfego: cada prefixo digitado pelo menos uma vez dentro do seu TTL está nele, tantos quantos cabem nos seus 4 GB. Depois, cada sugestão do modelo é posta no cache (cache-aside), então um prefixo que teve falha de cache e volta dentro do TTL é um acerto. Em testes de 90 segundos essa segunda parte acrescenta quase nada: os prefixos que voltam tão rápido são os populares, e eles já estão no cache aquecido. De qualquer forma, o cache responde cerca de 38% das requisições. Iniciar um servidor de GPU e carregar o modelo não são simulados, e um cartão Model Inference não pode ter escalonamento automático aqui. Os preços de GPU e de cache são os números didáticos do registro, não cotações.

## Coisas para experimentar

- Remova o cache da referência e rode o horário de pico. Quantas GPUs são necessárias para passar sem ele, e quanto elas custam?
- Dê 6 Instâncias ao cartão da primeira tentativa e rode "Um cartão de GPU é perdido". Depois divida-as em três cartões de 2.
- Defina os Slots de lote por GPU da referência em 32 e rode o horário de pico. Uma GPU com menos slots escreve menos tokens por segundo no total.
