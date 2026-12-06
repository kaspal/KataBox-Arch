# Solução comentada

## Para onde vai a carga

Os App Servers e o Load Balancer fazem pouco: repassam cada mensagem e esperam a resposta. O trabalho está nas GPUs, e o limite de uma GPU são os tokens que ela consegue escrever a cada segundo, não o número de slots que ela tem.

Antes do primeiro token, uma mensagem precisa de 200 ms mais a leitura do prompt a 5.000 tokens por segundo: 0,2 + 1.000 / 5.000 = 0,4 s para um prompt típico, 0,6 s para um longo. Esse é o tempo até o primeiro token (TTFT) quando nada espera. O limite é 1 s, então sobram só algumas centenas de milissegundos para fila.

Depois a resposta é escrita. Uma resposta sozinha vai a 80 tokens por segundo; com B dos 64 slots ocupados, cada uma vai a 80 × (1 − 0,5 × B ÷ 64). O trade-off do lote, em números para uma GPU:

| Slots ocupados | Velocidade de cada resposta | Uma resposta de 250 tokens leva | A GPU escreve no total |
| --- | --- | --- | --- |
| 16 | 70 tokens/s | 3,6 s | 1.120 tokens/s |
| 32 | 60 tokens/s | 4,2 s | 1.920 tokens/s |
| 48 | 50 tokens/s | 5,0 s | 2.400 tokens/s |
| 64 | 40 tokens/s | 6,3 s | 2.560 tokens/s |

Um lote mais cheio escreve mais tokens no total, e cada resposta fica mais lenta. O último quarto do lote (de 48 a 64) acrescenta só 7% mais tokens por segundo, e deixa toda resposta 25% mais lenta. E em 64 não sobra nada: a próxima mensagem espera por um slot, e essa espera conta no TTFT dela.

O pico é de 20 mensagens por segundo de cerca de 250 tokens cada: 5.000 tokens por segundo, mais na prática porque as respostas longas puxam a média para cima (os 250 são uma resposta típica, não a média). O dobro do tráfego são 10.000 tokens por segundo ou mais. Uma GPU escreve no máximo 2.560, então o dobro do tráfego precisa de quatro GPUs a 100% antes de qualquer outra coisa dar errado, e uma GPU a 100% forma fila.

O teste da GPU derruba o primeiro card vLLM a partir dos 20 segundos até o fim de uma execução de 2 minutos. As GPUs dele somem, e os outros cards precisam carregar o pico normal.

## O design de referência

Um Web client com um Timeout de 30.000 ms, 2 Novas tentativas, um Backoff entre tentativas de 200 ms e o Jitter do backoff em Completo (espera aleatória) envia as mensagens a um AWS ALB, que as distribui entre 4 App Servers Go. Eles chamam três cards vLLM on GPU em revezamento, cada um com 2 Instâncias (2 GPUs) e Slots de lote por GPU em 64: 6 GPUs. Ele custa cerca de US$ 4.709 por mês: US$ 4.404 pelas 6 GPUs, US$ 280 pelos App Servers e US$ 25 pelo ALB.

Em um dia normal as GPUs ficam cerca de 22% ocupadas (cerca de 14 de 64 slots cada), o p95 do TTFT fica em cerca de 0,6 s, o p95 da resposta inteira em cerca de 8,8 s, e não há erros.

"O dobro do tráfego por 2 minutos" dobra o tráfego a partir dos 20 segundos, por 2 minutos, em uma execução de 150 segundos. As seis GPUs dividem 40 mensagens por segundo, cerca de 6,7 cada, e ficam cerca de 50% ocupadas na execução: mais durante o tráfego dobrado, com folga em todo lote. Nada espera por um slot: o p95 do TTFT fica em cerca de 0,6 s, e o p95 da resposta inteira sobe para cerca de 10,7 s porque cada resposta é escrita um pouco mais devagar em um lote mais cheio. Não há erros.

"Um card de GPU cai" deixa 4 GPUs para o pico normal, 5 mensagens por segundo cada: a mesma carga por GPU da primeira tentativa em um dia normal. Por um ou dois segundos, até duas verificações de saúde seguidas acharem o card fora do ar, os App Servers continuam mandando um terço das mensagens para ele; essas chamadas falham na hora, e as novas tentativas do cliente, depois de uma espera aleatória de até 200 ms, chegam a um card que funciona. Cerca de 0,12% das mensagens falham, o p95 do TTFT fica em cerca de 0,6 s e o p95 da resposta inteira em cerca de 9,7 s.

Três cards de 2 GPUs é um tamanho que cobre os dois testes: seis GPUs para o dobro do tráfego, e quatro restantes quando um card cai. Dois cards de 3 GPUs também passam, pelo mesmo custo (cerca de 0,41% de erros quando um card cai, e um p95 de cerca de 10,9 s), já que 3 GPUs ainda carregam o pico normal.

Não há desafio de custo para este problema. A busca por um design mais barato que passe em todos os testes não encontrou nenhum: uma GPU a menos, ou um lote menor, falha no dobro do tráfego.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum conta slots. Dois cards vLLM de 2 GPUs com 64 Slots de lote por GPU seguram 256 respostas ao mesmo tempo; no pico, 20 mensagens por segundo de cerca de 4 segundos cada são só cerca de 80 respostas em andamento, e com o dobro do tráfego cerca de 160. Parece sobrar. Com o mesmo cliente, ALB e 4 App Servers, ela custa cerca de US$ 3.241 por mês, e passa em "Um dia normal": as GPUs ficam cerca de 36% ocupadas, o p95 do TTFT fica em cerca de 0,6 s e o p95 da resposta inteira em cerca de 9,5 s, um pouco mais lento que a referência porque os lotes estão mais cheios.

Com o dobro do tráfego, cada uma das 4 GPUs recebe 10 mensagens por segundo. Mais respostas no lote deixam toda resposta mais lenta, então cada uma segura seu slot por mais tempo, então há ainda mais respostas no lote: os lotes enchem até 64. Aí uma GPU cheia escreve 2.560 tokens por segundo e recebe pedidos de mais, e as mensagens extras esperam por um slot. As GPUs ficam cerca de 87% ocupadas na execução, o que significa cheias durante todo o tráfego dobrado. A partir de cerca de 24 segundos dentro dele, o p95 da resposta inteira passa de 15 s e sobe até cerca de 29 s; o p95 do TTFT no teste fica em cerca de 21 s, contra um limite de 1 s. Não há erros (o cliente espera até 30 s), mas ela falha nos dois limites de latência.

Quando um card cai, as 2 GPUs restantes recebem 10 mensagens por segundo cada: a mesma sobrecarga, desde os primeiros segundos depois da queda. O card sobrevivente fica cerca de 87% ocupado na execução, o p95 do TTFT fica em cerca de 18,5 s e o p95 da resposta inteira em cerca de 28 s.

Outras primeiras tentativas quebram de jeitos instrutivos:

- Cortar o lote pela metade piora, não melhora: três cards de 2 GPUs com 32 Slots de lote por GPU (as GPUs da referência) falham no dobro do tráfego com cerca de 45,9% de erros. Uma GPU com 32 slots escreve no máximo 32 × 40 = 1.280 tokens por segundo.
- Quatro cards de 1 GPU (as 4 GPUs da primeira tentativa, espalhadas) sobrevivem à queda de um card, porque só uma GPU vai embora, e ainda falham no dobro do tráfego.
- Cards desiguais quebram: cards de 2, 2 e 1 GPUs falham nos dois testes ocultos. Os App Servers se revezam entre cards, não entre GPUs, então o card de 1 GPU recebe tantas mensagens quanto um card de 2 GPUs e enche primeiro. Mantenha os cards do mesmo tamanho.
- Um card de 6 GPUs tem a capacidade da referência e falha no teste da GPU com cerca de 86,7% de erros: quando ele cai, não sobra nada.

A questão é esta: dimensione GPUs auto-hospedadas pelos tokens que elas escrevem, não pelos slots que seguram. Um lote cheio dá o máximo de tokens por segundo e as respostas mais lentas, e não deixa folga, então um pouco mais de tráfego vira fila, e a fila cai sobre o tempo até o primeiro token. Rode as GPUs entre metade e dois terços ocupadas no seu pior momento, e divida-as em cards iguais para que a queda de um deixe o suficiente.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada: um lote mais cheio, ou outro modelo, dá as mesmas respostas no que diz respeito ao simulador. A memória da GPU não é simulada: o limite de 64 respostas ao mesmo tempo em uma GPU vem do enunciado, não do simulador. O simulador deixaria você definir os Slots de lote por GPU em 128, e aí as 4 GPUs da primeira tentativa passam em todos os testes; uma GPU real ficaria sem memória para as conversas (o KV cache) e pausaria ou recusaria algumas delas. A desaceleração em um lote é uma linha reta, uma escolha de modelagem; velocidades reais dependem do modelo, da GPU, dos tamanhos dos prompts e das configurações do vLLM. Iniciar um servidor de GPU e carregar o modelo não são simulados, e um card Model Inference não pode ter escalonamento automático aqui. O preço da GPU é o número didático do registro (um nó de GPU a US$ 734 por mês, um preço por hora × 730), não uma cotação.

## Coisas para tentar

- Defina os Slots de lote por GPU da primeira tentativa em 32 e execute "Um dia normal". Veja quão ocupadas ficam as GPUs.
- Remova o terceiro card da referência e dê aos outros dois 3 Instâncias cada. Execute "Um card de GPU cai" e compare os números com os da referência.
- Dê ao terceiro card da referência 1 Instância e execute o dobro do tráfego. Qual card enche primeiro, e por quê?
