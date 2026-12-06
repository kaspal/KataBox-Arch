# Solução comentada

## Para onde vai a carga

Um turno são três chamadas de modelo seguidas, e o App Server espera cada uma antes de começar a próxima. O usuário ouve a soma. Com os valores padrão dos cartões e um turno típico (um prompt de 300 tokens e uma resposta de 15 tokens), as etapas levam:

- fala para texto no Triton: 5 ms + 300 ÷ 5.000 tokens/s = 65 ms;
- o modelo de linguagem no vLLM: 200 ms para começar, 300 ÷ 5.000 = 60 ms para ler o prompt e 15 ÷ 80 tokens/s ≈ 188 ms para escrever a resposta, cerca de 450 ms no total;
- texto para fala no Triton: 5 ms + 300 ÷ 50.000 = 6 ms, mais uma unidade de saída, cerca de 24 ms.

Isso dá cerca de 540 ms. Um turno longo (450 tokens de entrada, 30 de saída) leva cerca de 95 + 665 + 26 ≈ 790 ms. A maior parte é o modelo de linguagem, e a maior parte disso é escrever a resposta.

Duas coisas comem o resto de 1,2 s. A primeira é o tempo de partida: o Tempo até o primeiro token das APIs hospedadas é de 500 a 600 ms por padrão, contra 200 ms do vLLM, então um modelo de linguagem hospedado gasta cerca de metade do orçamento antes de escrever uma palavra. A segunda é a própria GPU. Uma GPU vLLM tem 16 slots, e cada requisição escreve a 80 × (1 − 0,5 × ocupados ÷ slots) tokens por segundo. A 20 turnos por segundo, com cada chamada ao modelo de linguagem levando de 0,5 a 0,6 s, cerca de 12 slots estão ocupados a qualquer momento. Em uma GPU, isso são três quartos dos slots, então toda resposta é escrita a cerca de 50 tokens por segundo em vez de 80, e a resposta longa leva 600 ms em vez de 375 ms.

Os testes ocultos tiram essa sobra. "Um modelo fica 300 ms mais lento" soma 300 ms a cada chamada de um cartão de Inferência de modelo (o primeiro colocado no design; nos designs daqui, o modelo de linguagem) a partir dos 15 segundos, por 40 segundos. "O triplo de turnos por 30 s" envia 60 turnos por segundo do segundo 15 ao segundo 45: cerca de 30 slots ocupados.

## O design de referência

Um Cliente móvel mantém a sessão em um WebSocket Gateway Socket.IO com 2 instâncias, que segura 200.000 conexões nos valores padrão (100.000 cada), mais do que as 150.000 sessões. O gateway repassa os turnos a 2 App Servers Go. Eles chamam um NVIDIA Triton com o Tipo de modelo "Embeddings" e uma Velocidade do prompt de 50.000 tokens/s para fala para texto, um vLLM em GPU com 4 instâncias e uma Velocidade do prompt de 10.000 tokens/s para o modelo de linguagem, e um NVIDIA Triton com o Tipo de modelo "Classificador" e uma Velocidade do prompt de 50.000 tokens/s para texto para fala. Isso custa cerca de US$ 6.152 por mês: US$ 2.936 pelas 4 GPUs do modelo de linguagem, US$ 1.468 por cartão Triton (2 GPUs cada), US$ 140 pelos App Servers e US$ 140 pelo gateway.

As velocidades de prompt maiores reduzem a leitura do prompt do turno longo de 90 + 90 ms para 9 + 45 ms. Em uma noite normal, os 64 slots do modelo de linguagem ficam cerca de 14% ocupados, então as respostas são escritas perto dos 80 tokens por segundo completos. O p95 é de cerca de 712 ms, sem erros e com todas as sessões conectadas.

Quando o modelo de linguagem fica 300 ms mais lento, cada chamada segura o slot 0,3 s a mais, cerca de 6 slots ocupados a mais: ainda menos de um terço de 64. O p95 sobe para cerca de 977 ms, abaixo do limite, sem erros. Se a lentidão atingisse um dos cartões de fala, somaria os mesmos 300 ms e nada mais.

Quando os turnos triplicam, cerca de 30 dos 64 slots ficam ocupados, e as respostas são escritas a cerca de três quartos da velocidade completa. O p95 é de cerca de 741 ms, sem erros.

Para o desafio de custo, um design de prova sai por US$ 4.614, 75% do custo da referência, na meta de 75%. Ele mantém a mesma forma com 3 GPUs de modelo de linguagem em vez de 4, uma instância Triton para fala para texto e uma instância de App Server.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é o mesmo design com uma GPU de modelo de linguagem: a carga média cabe nos 16 slots dela, e ela fica só cerca de três quartos ocupada. Custa cerca de US$ 3.950 e passa em "Uma noite normal" com p95 de cerca de 1.145 ms. Passa por pouco: em 15 dos 60 segundos o p95 daquele segundo passa de 1,2 s, porque toda resposta é escrita a cerca de 50 tokens por segundo.

Quando o modelo de linguagem fica 300 ms mais lento, mais 6 slots ficam ocupados, e 12 + 6 é mais que 16. Os turnos começam a ficar na fila por um slot. O p95 sobe segundo a segundo, de cerca de 1,9 s no segundo 19 para cerca de 4,8 s no segundo 38, e a partir do segundo 41 o app desiste dos turnos depois de 5 s. Cerca de 29,8% dos turnos falham.

Quando os turnos triplicam, são necessários cerca de 30 slots e existem 16. A fila cresce desde o primeiro segundo, e a partir do segundo 22 a maioria dos turnos estoura o tempo. Cerca de 73,5% dos turnos falham.

Levar o modelo de linguagem para uma API hospedada remove os slots, mas não o problema. Com um cartão Gemini API (500 ms até o primeiro token, 120 tokens por segundo) e os limites aumentados, uma noite normal tem p95 de cerca de 939 ms, e a lentidão de 300 ms leva a cerca de 1.215 ms, acima do limite. Também custa cerca de US$ 31.500 por mês, porque cada token é cobrado: um cartão Claude API é mais lento (p95 de cerca de 1.168 ms) e custa cerca de US$ 63.300. Duas GPUs passam em uma noite normal (cerca de 868 ms) e na lentidão (cerca de 1.168 ms, por pouco), e ainda falham nos turnos triplicados com cerca de 31,6% de erros.

A lição é esta: um turno de voz é uma cadeia, e o orçamento dele é a soma de todas as etapas, incluindo o tempo que cada uma espera para começar e o tempo que passa em uma GPU ocupada. Gaste o mínimo possível dele em cada etapa (modelos que começam rápido, respostas curtas, o primeiro pedaço de áudio em vez do trecho inteiro), e mantenha as GPUs quase ociosas, para que uma etapa lenta ou uma multidão tenha sobra para usar.

## O que o simulador deixa de fora

O streaming entre as etapas não é simulado. Aqui cada etapa espera a anterior terminar: o modelo de linguagem escreve a resposta inteira antes de o texto para fala começar. Um pipeline de voz real faz streaming: a fala para texto transcreve enquanto o usuário ainda está falando, as primeiras palavras do modelo de linguagem vão para o texto para fala assim que são escritas, e a resposta toca enquanto o resto é escrito. Com uma resposta de 30 tokens e o texto para fala começando depois dos 6 primeiros tokens, isso economiza cerca de (30 − 6) ÷ 80 ≈ 300 ms. Este problema substitui isso pelo que o simulador modela: respostas curtas, texto para fala contado até o primeiro pedaço de áudio, modelos que começam rápido e folga de GPU. Os tempos de turno dele são os de um pipeline que entrega resultados prontos, então um pipeline com streaming seria mais rápido do que o mostrado.

A qualidade das transcrições, das respostas e das vozes não é simulada, e nada aqui diz qual modelo soa ou responde melhor. Os modelos de fala são cartões de Inferência de modelo com os tipos "Embeddings" e "Classificador", que representam só o tempo deles: o simulador sorteia um tamanho de prompt por turno e o cobra nas três chamadas. O áudio em si, a rede a partir do celular, a detecção do fim da fala, usuários interrompendo a resposta e a memória da GPU não são simulados. O tempo até o primeiro token é registrado em cada chamada de modelo, então este problema avalia a latência do turno. O preço da GPU é um valor da classe g5.xlarge, e os preços de tokens são os valores didáticos do registro.

## Coisas para testar

- Defina o modelo de linguagem com 1 GPU e execute "Uma noite normal". Veja os segundos cujo p95 passa de 1,2 s, e calcule a velocidade da resposta com 12 slots ocupados de 16.
- Substitua o cartão vLLM por um cartão Gemini API e aumente os limites dele. Compare o p95 e o custo mensal com a referência.
- Defina o modelo de linguagem com 2 GPUs e execute "O triplo de turnos por 30 s". Conte os slots ocupados de que ele precisa.
