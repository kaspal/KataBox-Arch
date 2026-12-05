# Solução comentada

## Para onde vai a carga

Toda pergunta faz três chamadas em sequência: o embedding, a busca vetorial e o modelo de chat. O modelo de chat leva mais tempo e mais dinheiro, mas escala do jeito de sempre: mais GPUs, mais slots de lote. A etapa fácil de esquecer é a busca vetorial, porque uma única busca parece barata.

Ela é barata em tempo, não em slots. No simulador, uma busca custa o tempo de serviço do cartão, de 2 ms, vezes 1 + log2 dos vetores por shard em milhões, vezes √(vizinhos ÷ 10). Com 1.000 milhões de vetores em um shard e 100 vizinhos, isso dá 2 × (1 + log2 1.000) × √10 ≈ 2 × 11,0 × 3,16 ≈ 69 ms. Um shard executa 16 buscas ao mesmo tempo, então termina no máximo cerca de 16 ÷ 0,069 ≈ 230 buscas por segundo, e menos quando a cauda lenta entra na conta. Um dia normal envia 150. Um shard já fica cerca de três quartos ocupado.

Dividir o índice em shards quase não encurta uma busca: com 2 shards, cada um guarda 500 milhões de vetores, mas todos os shards respondem e o mais lento define o tempo, então uma busca ainda leva cerca de 70 ms. O que os shards adicionam são slots: 2 shards executam 32 buscas ao mesmo tempo. Um segundo nó ligado com Replicar também adiciona slots, e é a única coisa que mantém as buscas respondidas quando um nó é perdido.

Os testes ocultos verificam as duas coisas. "As perguntas dobram por 30 s" envia 300 perguntas por segundo do segundo 15 ao segundo 45. "Um nó de busca vetorial é perdido no dia do lançamento" roda o teste inteiro a 1,5 vez o pico (225 perguntas por segundo) e derruba o primeiro cartão de Banco de dados vetorial aos 20 segundos, por 30 segundos. Enquanto ele está fora, o que sobrevive carrega todas as 225 buscas por segundo.

## O design de referência

Um AWS ALB envia as perguntas para 4 Go App Servers com concorrência de 512 por instância. Eles mantêm seu slot durante a resposta inteira, cerca de 5 s no p95, então precisam de muitos slots, não de muita CPU. O embedding roda no NVIDIA Triton, 2 instâncias com o tipo de modelo "Embeddings" e velocidade do prompt de 50.000 tokens/s. A busca roda em um Banco de dados vetorial Qdrant com 2 shards e 1.000 milhões de vetores, ligado com Replicar a um segundo Qdrant com as mesmas configurações, e os App Servers consultam os dois. A resposta vem do vLLM em GPU, 12 instâncias com 128 slots de lote por GPU. O timeout do cliente web é de 15.000 ms, para que uma resposta longa não seja cortada.

Custa cerca de US$ 11.621 por mês: US$ 8.808 pelas 12 GPUs do modelo de chat, US$ 1.468 pelas 2 GPUs de embedding, US$ 520 por cada Qdrant (2 shards cada), US$ 280 pelos App Servers e US$ 25 pelo ALB. O modelo de chat é três quartos da conta; a busca vetorial inteira fica abaixo de um décimo.

Em um dia normal, cada Qdrant fica cerca de 20% ocupado, as GPUs de chat cerca de 27% e os App Servers cerca de 21%. O tempo até o primeiro token fica em cerca de 0,7 s no p95, a resposta inteira em cerca de 4.957 ms no p95, e não há erros.

Quando as perguntas dobram, os dois cartões Qdrant têm 64 slots de busca entre eles e ficam longe de encher. O tempo até o primeiro token fica em cerca de 0,7 s no p95, a resposta inteira leva cerca de 5.924 ms no p95 (as GPUs dividem sua velocidade entre mais respostas), e 0,007% das perguntas falham.

Quando um nó é perdido no dia do lançamento, cerca de 1,66% das perguntas falham, todas nos 2 segundos, mais ou menos, antes de os health checks perceberem o nó morto. O teste permite 3% de erros e 97% de disponibilidade. Depois disso, toda busca vai para o Qdrant sobrevivente, cujos 2 shards executam 32 buscas ao mesmo tempo: 225 buscas por segundo o deixam pouco mais da metade ocupado. O tempo até o primeiro token fica em cerca de 0,7 s no p95 e a resposta inteira em cerca de 5.366 ms.

As duas metades são necessárias. Um Qdrant com 2 shards e sem réplica passa pelo pico, mas falha cerca de 49,3% das perguntas quando é perdido. Dois cartões Qdrant com 1 shard cada também passam pelo pico, mas quando um é perdido o sobrevivente tem 16 slots para 225 buscas por segundo: ele transborda, e cerca de 7,6% das perguntas falham.

Para o desafio de custo, a busca de prova não encontrou nada abaixo de 90% do custo da referência (US$ 10.487): as GPUs definem a conta, e têm pouco a ceder. Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com um Qdrant de 1 shard e sem réplica. Custa cerca de US$ 10.841 e passa em "Um dia normal": seu único shard fica cerca de 78% ocupado, e o p95 fica em cerca de 4.957 ms, sem erros.

Quando as perguntas dobram, 300 buscas por segundo encontram um shard que termina cerca de 230 na melhor das hipóteses. Sua fila enche, e as perguntas que a encontram cheia são recusadas: cerca de 23,0% das perguntas falham, quase todas durante os 30 segundos do pico. O modelo de chat, maior e mais caro, nem chega a vê-las.

Quando o nó é perdido no dia do lançamento, não há mais nada a consultar. A 1,5 vez o pico, o shard solitário já está acima do seu limite e falha algumas perguntas antes da queda; depois, por 30 segundos, toda pergunta falha. Cerca de 57,1% das perguntas falham no total.

A lição é esta: em um pipeline de recuperação, toda pergunta passa pela busca vetorial, então ela precisa ser dimensionada como qualquer outro servidor. Shards e réplicas adicionam slots de busca, mas só uma réplica mantém o índice respondendo quando um nó é perdido, e o sobrevivente precisa ter os slots para carregar a carga inteira sozinho.

## O que o simulador deixa de fora

Ele não julga respostas: se os 100 trechos encontrados são os certos (recall) e se a resposta está correta não são simulados, e nada aqui diz quantos vizinhos ou qual modelo dá boas respostas. O tempo de busca é uma escolha de modelagem (uma fórmula sobre vetores por shard, vizinhos e shards), não uma medição do Qdrant; dimensões dos vetores, memória, tempo de construção do índice e atualizações do índice não são simulados. O simulador sorteia um tamanho de prompt por pergunta e o cobra nas duas chamadas de modelo, então a velocidade do prompt do cartão de embedding é alta para representar uma pergunta curta. O tempo até o primeiro token é medido em cada chamada de modelo, então seu p95 mistura as chamadas de embedding (curtas) com as chamadas de chat. A transmissão de tokens pela rede, a memória da GPU e o KV cache não são simulados. O preço da GPU é um valor da classe g5.xlarge, e o preço do Banco de dados vetorial é um valor didático ainda marcado como precisando de fonte.

## Coisas para testar

- Defina os cartões Qdrant com 1 shard cada e rode "Um nó de busca vetorial é perdido no dia do lançamento". Observe a fila do cartão sobrevivente.
- Remova a réplica e dê 4 shards ao único Qdrant. Qual teste oculto ainda falha, e por que mais shards não ajudam nele?
- Reduza as GPUs de chat para 8 e rode "As perguntas dobram por 30 s". Compare o tempo até o primeiro token com o p95 da resposta inteira.
