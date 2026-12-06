# Solução comentada

## Para onde vai a carga

Três partes do design seguram algo por muito tempo, e cada uma precisa ser dimensionada por quanto segura ao mesmo tempo.

- **Conexões.** Um milhão de WebSockets a 20 KB cada são cerca de 20 GB de memória de gateway. Uma instância Phoenix Channels mantém até 1.000.000 de conexões, mas com os 8 GB de Memória padrão só cerca de 419.000; com 16 GB, cerca de 838.000. Duas instâncias de 16 GB mantêm cerca de 1,68 milhão, então um milhão as enche em cerca de 60%.
- **Streams nos App Servers.** Um App Server segura o seu slot até a resposta ter sido transmitida, cerca de 6 s. No pico de 150 mensagens por segundo, isso dá cerca de 900 slots ocupados ao mesmo tempo (lei de Little), muito mais do que os 2 × 64 padrão.
- **Respostas nas GPUs.** Esta é a parte cara, e a parte da qual depende o tempo até o primeiro token.

Antes do primeiro token, uma mensagem precisa de 200 ms mais a leitura do prompt a 5.000 tokens por segundo: 0,2 + 1.000 ÷ 5.000 = 0,4 s para um típico, 0,6 s para um longo. Esse é o tempo até o primeiro token quando há um slot livre, e o limite é 1 s. Com B dos 64 slots de uma GPU ocupados, cada resposta é escrita a 80 × (1 − 0,5 × B ÷ 64) tokens por segundo, então uma GPU cheia escreve no máximo 64 × 40 = 2.560 tokens por segundo. E quando os 64 slots estão ocupados, uma mensagem nova espera por um: a espera é somada ao seu tempo até o primeiro token, e cresce enquanto chegarem mais mensagens do que saem.

No pico, 150 mensagens por segundo de 300 tokens típicos são 45.000 tokens por segundo: cerca de 18 GPUs com lotes cheios. Essa é a armadilha. Lotes cheios são exatamente o ponto em que as mensagens começam a esperar, e a resposta média é mais longa do que a típica (as respostas longas a puxam para cima), então 18 GPUs são menos do que a capacidade com lotes cheios, não mais.

## O design de referência

Um cliente Mobile com Timeout de 60.000 ms se conecta a um card WebSocket Gateway Phoenix Channels com 2 instâncias e 16 GB de Memória. O gateway passa as mensagens para um card App Server Go com 4 instâncias e Concorrência por instância de 512. Os App Servers chamam quatro cards vLLM on GPU, os nós de GPU A a D, cada um com 7 Instâncias e Slots de lote por GPU em 64: 28 GPUs. Custa cerca de US$ 20.972 por mês: US$ 20.552 pelas 28 GPUs, US$ 280 pelos App Servers e US$ 140 pelos gateways.

Em uma noite normal, as GPUs ficam cerca de 28% ocupadas, o tempo até o primeiro token p95 é de cerca de 614 ms (o tempo de leitura dos prompts longos: nada espera) e o p95 da resposta inteira é de cerca de 10,7 s. No pico, as GPUs ficam cerca de 49% ocupadas, cerca de metade dos slots de cada GPU, e o tempo até o primeiro token p95 fica em cerca de 614 ms: o pico nunca enche um lote, então nenhuma mensagem espera por um slot. O p95 da resposta inteira sobe para cerca de 12,1 s, porque lotes mais cheios escrevem cada resposta um pouco mais devagar. Os App Servers ficam cerca de 43% ocupados. Não há erros.

Por que cada propriedade mudou:
- **Timeout do Client 60.000 ms.** Uma resposta é transmitida por vários segundos, e as mais longas passam de 30 s em um lote ocupado; os 5 s padrão as cortariam.
- **Memória do gateway 16 GB.** Com os 8 GB padrão, duas instâncias mantêm cerca de 838.000 conexões, menos de um milhão, e "Uma noite normal" falha de cara (cerca de 99,9% de erros).
- **Concorrência por instância do App Server 512, 4 instâncias.** Cerca de 900 streams ficam abertos no pico. Com 4 instâncias nos 64 slots padrão, os App Servers descartam mensagens mesmo em uma noite normal (cerca de 14,5% de erros).
- **Slots de lote por GPU 64.** O padrão do card vLLM é 16. Com 16 slots, uma GPU cheia escreve só 640 tokens por segundo: as mesmas 28 GPUs ficam cheias em uma noite normal, e o p95 da resposta inteira é de cerca de 43,8 s.
- **28 GPUs em quatro nós.** O pico deixa cerca de metade dos slots livres. 24 GPUs também passam (cerca de 62% ocupadas no pico, os mesmos 614 ms); 21 GPUs ficam no limite, com um tempo até o primeiro token p95 de cerca de 1,55 s em uma execução e aprovação em outras.

O desafio de custo não encontrou nenhum design abaixo de 80% do custo da referência que passe (o melhor custo foi 89%): as GPUs são 98% da conta, e uma frota pequena o suficiente para economizar um quinto dela enche os lotes no pico.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum dimensiona a frota pelos tokens do pico com lotes cheios: 150 × 300 = 45.000 tokens por segundo, divididos por 2.560, dão 17,6, então 18 GPUs em três nós de 6. Com o mesmo cliente, os mesmos gateways e App Servers, ela custa cerca de US$ 13.632 por mês e passa em "Uma noite normal": as GPUs ficam cerca de 49% ocupadas, o tempo até o primeiro token p95 é de cerca de 614 ms e o p95 da resposta inteira de cerca de 12,1 s.

No pico, cada uma das 18 GPUs recebe cerca de 8,3 mensagens por segundo, e com a resposta média mais longa do que os 300 tokens típicos, isso pede mais do que os 2.560 tokens por segundo que uma GPU cheia consegue escrever. Os lotes enchem (cerca de 93% ocupados na execução) e as mensagens novas ficam na fila por um slot. A fila cresce durante os 3 minutos inteiros: o tempo até o primeiro token p95 é de cerca de 26,7 s contra um limite de 1 s, e o p95 da resposta inteira de cerca de 37,4 s contra 20 s. Quase não há erros (o app espera até 60 s); os usuários só ficam olhando para um balão vazio.

A lição é esta: em um produto com streaming, o tempo até o primeiro token é a latência que os usuários sentem, e ele depende de uma coisa só: se há um slot de lote livre quando a mensagem chega. Uma GPU escreve mais tokens com um lote cheio, que é exatamente quando não há slots livres. Dimensione a frota para que o pico deixe espaço em cada lote, e dimensione os gateways e os App Servers pelo que eles seguram ao mesmo tempo, não por requisições por segundo.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada. O stream em si não é simulado token por token: o WebSocket leva a mensagem para dentro e a resposta conta como pronta quando o último token é escrito; o trabalho dos gateways por token enviado não é modelado. A leitura do prompt (prefill) não fica mais lenta com um lote ocupado aqui, uma simplificação: em uma GPU real, prompts longos competem com as respostas sendo escritas. A memória das GPUs não é simulada, então o limite de 64 respostas por GPU vem do enunciado. A desaceleração em um lote é uma linha reta, uma escolha de modelagem. Iniciar nós de GPU e carregar o modelo não são simulados, e um card Model Inference não pode ter escalonamento automático aqui; uma frota real escalaria entre a tarde tranquila e o pico da noite. O preço da GPU é o valor didático do registro.

## Coisas para experimentar

- Tire um nó da referência (três nós de 7) e execute o pico. Depois, três nós de 8.
- Defina os Slots de lote por GPU da referência como o padrão do card, 16, e execute "Uma noite normal". Conte os tokens por segundo que uma GPU consegue escrever.
- Volte a Memória do gateway para 8 GB e conte as conexões que duas instâncias mantêm.
