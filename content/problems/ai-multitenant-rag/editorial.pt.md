# Solução comentada

## Para onde vai a carga

Toda pergunta, seja qual for o inquilino que a envia, faz as mesmas três chamadas: o embedding, a busca vetorial e o modelo de chat. Os cartões por trás delas são compartilhados por todos os inquilinos, então a capacidade deles também é compartilhada. Nada em uma fila sabe de quem é a pergunta.

A busca vetorial custa o tempo de serviço do cartão de 2 ms, vezes 1 + log2 dos vetores por shard em milhões, vezes √(vizinhos ÷ 10). Com 500 milhões de vetores em um shard e 50 vizinhos, isso dá 2 × (1 + log2 500) × √5 ≈ 2 × 10,0 × 2,24 ≈ 45 ms. Um shard roda 16 buscas ao mesmo tempo, então termina no máximo cerca de 16 ÷ 0,045 ≈ 360 buscas por segundo. Um dia normal envia 100.

O modelo de chat é o recurso compartilhado maior. No vLLM uma resposta espera 200 ms, lê o prompt a 5.000 tokens por segundo (cerca de 0,3 s para 1.500 tokens), depois escreve 200 tokens a 80 tokens por segundo (cerca de 2,5 s) quando a GPU está ociosa. À medida que os slots de lote de uma GPU enchem, toda resposta nela fica mais lenta, até a metade da velocidade quando está cheia. Então um inquilino que envia mais perguntas não só ocupa slots: ele deixa as respostas de todos os outros mais lentas.

Os dois testes ocultos puxam em direções opostas. Em "O inquilino grande traz todos os seus times", o inquilino grande envia 4 vezes seu tráfego durante todo o teste: 80 perguntas por segundo em vez de 20, cerca de 160 no total. São clientes pagantes, então nenhuma pode ser recusada. Em "O script de um inquilino inunda o serviço", o inquilino médio envia 50 vezes seu tráfego durante todo o teste: 500 perguntas por segundo, cerca de 590 no total.

Um limite por inquilino precisa ficar entre os dois: acima de 80 por segundo, para o inquilino grande passar, e o contrato diz 100. Mas um limite de 100 ainda deixa o inquilino que inunda enviar 100 por segundo. Os cartões compartilhados precisam carregar o tráfego normal de todos os outros mais um inquilino no limite: 20 + 70 + 100 = 190 perguntas por segundo. Esse número, e não os 100 de um dia normal, define o tamanho das GPUs.

## O design de referência

O cliente web (timeout de 15.000 ms) envia toda pergunta por um Rate Limiter, Redis token bucket, com Limite 100 e Rajada 100, e depois por um AWS ALB. O limitador mantém um bucket para cada chave de API, então cada um dos 402 inquilinos recebe os próprios 100 por segundo. Atrás do ALB, 4 App Servers Go com concorrência de 512 por instância mantêm seu slot durante toda a resposta. O embedding roda no NVIDIA Triton, 1 instância com o tipo de modelo "Embeddings" e velocidade do prompt de 50.000 tokens/s. A busca roda em um Vector Database Qdrant com 1 shard e 500 milhões de vetores. A resposta vem do vLLM em GPU, 10 instâncias com 128 slots de lote por GPU.

Custa cerca de US$ 8.669 por mês: US$ 7.340 pelas 10 GPUs de chat, US$ 734 pela GPU de embeddings, US$ 280 pelos App Servers, US$ 260 pelo Qdrant, US$ 30 pelo limitador e US$ 25 pelo ALB.

Em um dia normal as GPUs de chat ficam cerca de 28% ocupadas, o Qdrant cerca de 33% e os App Servers cerca de 18%. A resposta inteira leva cerca de 6.541 ms no p95, o tempo até o primeiro token fica abaixo de 0,9 s no p95, e 0,017% das perguntas falham.

Quando o inquilino grande move seus times, as 80 perguntas por segundo dele ficam abaixo do limite de 100, então nada é recusado. As GPUs ficam cerca de 50% ocupadas e o Qdrant cerca de 54%. A resposta inteira leva cerca de 7.366 ms no p95, e nenhuma pergunta falha.

Quando o script inunda, o limitador deixa passar 100 das 500 perguntas por segundo dele e recusa as outras 400 com um 429, o que conta como sucesso para esse inquilino. Os cartões compartilhados veem cerca de 190 perguntas por segundo: as GPUs ficam cerca de 66% ocupadas, o Qdrant cerca de 64% e os App Servers cerca de 43%. A resposta inteira leva cerca de 8.295 ms no p95, e 0,017% das perguntas falham.

Cada parte do design é necessária, e as variantes mostram isso:

- Com o mesmo design e só 8 GPUs de chat, ele passa na entrada do inquilino grande (p95 de cerca de 8.461 ms), mas não na enxurrada: as 100 por segundo que o limite ainda deixa entrar enchem as GPUs, toda resposta fica mais lenta, e o p95 chega a cerca de 12.573 ms.
- Com Limite 60, a enxurrada passa, mas a entrada do inquilino grande falha: cerca de 20 das 80 perguntas por segundo do inquilino grande são recusadas, cerca de 11,4% de todas as perguntas.
- Com Limite 150, a entrada passa, mas a enxurrada deixa entrar 150 por segundo e o p95 chega a cerca de 12.825 ms.
- Sem limitador nenhum, dinheiro não compra uma aprovação dentro do orçamento: 24 GPUs de chat e 2 shards (US$ 19.175) ainda falham em cerca de 41,0% das perguntas na enxurrada, e são necessárias 30 GPUs, 3 shards e 8 instâncias de App Server para passar, a cerca de US$ 24.119.

Para o desafio de custo, a busca por provas não encontrou nada abaixo de 90% do custo da referência (US$ 7.795): as GPUs de chat são a maior parte da conta, e a enxurrada precisa delas. Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum não tem Rate Limiter e tem 8 GPUs de chat, dimensionadas para a entrada do inquilino grande com alguma folga. Custa cerca de US$ 7.171. Passa em "Um dia normal" (p95 de cerca de 6.805 ms, 0,017% de erros) e em "O inquilino grande traz todos os seus times" (p95 de cerca de 8.461 ms, 0,094% de erros, as GPUs cerca de 71% ocupadas).

Quando o script inunda, todas as 590 perguntas por segundo chegam aos cartões compartilhados. Nos primeiros segundos o Qdrant recebe 590 buscas por segundo contra as cerca de 360 que seu shard consegue terminar: a fila dele enche, e cerca de 21.000 buscas são descartadas ao longo do teste. As perguntas que passam por ele enchem as GPUs, que rodam cerca de 97% ocupadas, então toda resposta fica mais lenta até as respostas levarem mais que os 15 segundos dos clientes. Os App Servers, mantendo um slot para cada uma dessas respostas lentas, ficam cerca de 92% ocupados. Cerca de 84,2% de todas as perguntas falham.

Os outros inquilinos não fizeram nada de errado, e falham também. As perguntas deles são iguais às do script (o mesmo caminho, os mesmos tamanhos de prompt e resposta), e esperam nas mesmas filas nos mesmos cartões, então falham mais ou menos com a mesma frequência. Execute o mesmo teste sem o tráfego do inquilino que inunda e este design não tem erro nenhum.

A lição é esta: em um serviço compartilhado, o tráfego de um inquilino é a latência de todos. Quando você não pode dar a cada inquilino as próprias máquinas, dê a cada um uma cota, defina-a a partir do que você promete ao seu maior inquilino, e dimensione a capacidade compartilhada para o tráfego normal mais um inquilino nessa cota.

## O que o simulador deixa de fora

Ele não avalia respostas: se os 50 trechos encontrados são os certos e se a resposta está correta não é simulado. Ele também não mantém os dados dos inquilinos separados: em um serviço real cada busca só pode ver os documentos do próprio inquilino (um filtro ou um índice separado por inquilino), e um vazamento entre inquilinos é uma falha de segurança que o simulador não consegue ver. Todo tipo de requisição é espalhado por todos os cartões correspondentes, então as medidas reais de isolamento (um índice ou shard separado para o inquilino grande, pools de GPU separados por faixa de inquilino, uma fila justa ou com prioridade por inquilino no servidor de modelo) não podem ser montadas aqui; uma cota por chave de API é o isolamento que o simulador oferece. Um único Limite vale para toda chave, enquanto planos reais costumam ter faixas. O limitador conta perguntas, não tokens. O tempo de busca é uma escolha de modelagem (uma fórmula sobre vetores por shard, vizinhos e shards), não uma medição do Qdrant; dimensões dos vetores, memória e atualizações do índice não são simuladas. O simulador sorteia um tamanho de prompt por pergunta e o cobra nas duas chamadas ao modelo, então a velocidade do prompt do cartão de embeddings é alta para representar uma pergunta curta. O tempo até o primeiro token é medido em cada chamada ao modelo, então seu p95 mistura as chamadas de embeddings com as de chat. Streaming pela rede, memória da GPU e o KV cache não são simulados. O preço da GPU é um valor da classe g5.xlarge, e o preço do Vector Database é um valor didático ainda marcado como precisando de fonte.

## Coisas para testar

- Remova o Rate Limiter e execute "O script de um inquilino inunda o serviço". Observe os descartes do Qdrant nos primeiros segundos, depois a utilização das GPUs.
- Defina o Limite em 60, depois em 150, e execute os dois testes ocultos a cada vez. Qual falha, e por quê?
- Mantenha o limitador e reduza as GPUs de chat para 8. A entrada do inquilino grande ainda passa; descubra por que a enxurrada não passa, a partir de 190 perguntas por segundo e da lentidão à medida que as GPUs enchem.
