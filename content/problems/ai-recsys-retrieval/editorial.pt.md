# Solução comentada

## Para onde vai a carga

Uma requisição que dá falha de cache faz duas chamadas seguidas: a busca vetorial que recupera 50 candidatos e o classificador que os reordena. O classificador é o card mais caro, mas é rápido: no NVIDIA Triton uma chamada leva cerca de 5 ms para começar, 10 ms para ler 50 tokens e um pouco mais para a resposta de um token, e uma GPU tem 64 slots de lote. O passo que se esgota primeiro é a busca vetorial.

No simulador uma busca custa o tempo de serviço do card, 2 ms, vezes 1 + log2 dos vetores por shard em milhões, vezes √(vizinhos ÷ 10), vezes 1 + 0,15 ln(shards). Com 5 milhões de vetores em um shard e 50 vizinhos, isso dá 2 × (1 + log2 5) × √5 ≈ 2 × 3,3 × 2,2 ≈ 15 ms. Um shard roda 16 buscas ao mesmo tempo, então termina no máximo cerca de 16 ÷ 0,015 ≈ 1.070 buscas por segundo, e menos quando a cauda lenta entra na conta. Um dia normal envia até 600, e um cache quase não muda isso: a popularidade dos itens é uma cauda longa, então menos de uma requisição em dez encontra sua lista no cache.

Duas coisas podem quebrar a busca, e os testes ocultos verificam uma cada:

- **"Uma promoção triplica o tráfego"** roda o teste inteiro a 1.800 requisições por segundo. São mais buscas do que um shard consegue rodar, faça o cache o que fizer. A correção são mais slots: shards. Com 2 shards cada um guarda 2,5 milhões de vetores, uma busca leva cerca de 2 × 2,3 × 2,2 × 1,1 ≈ 11,5 ms, e 32 slots terminam cerca de 2.800 buscas por segundo.
- **"Um item viraliza"** deixa a popularidade muito mais concentrada durante o teste inteiro (um item recebe cerca de 61% de todas as visualizações, os poucos seguintes a maior parte do resto) e multiplica o tráfego por 6 do segundo 15 ao segundo 45: 3.600 requisições por segundo, cerca de 2.200 delas para o mesmo item. As buscas de um item sempre vão para o mesmo shard, então esse shard recebe 2.200 buscas por segundo. Nenhum shard consegue terminar tantas: adicionar shards espalha os outros itens, não este. A correção é parar de mandar essas requisições para a busca. Todo comprador que abre o item viral recebe a mesma lista, então um cache responde a eles depois do primeiro.

## O design de referência

Um AWS ALB envia as requisições a 4 App Servers Go. Eles primeiro consultam um Cache Redis com 4 GB de memória e um TTL de 300 s; 4 GB comportam cerca de 2 milhões de listas de 2 KB. Em uma falha de cache eles buscam em um Vector Database Qdrant com 2 shards e 5 milhões de vetores, depois reordenam no NVIDIA Triton, 1 instância com o tipo de modelo "Classificador".

Ele custa cerca de US$ 1.608 por mês: US$ 734 para a GPU do Triton, US$ 520 para o card Qdrant (2 shards a US$ 260), US$ 280 para os App Servers, US$ 49 para o Cache Redis e US$ 25 para o ALB.

Em um dia normal o card Qdrant fica cerca de 23% ocupado, os App Servers cerca de 9% e a GPU cerca de 14%. O p95 é de cerca de 62 ms e não há erros.

Quando uma promoção triplica o tráfego, os shards carregam três vezes as buscas de um dia normal e ficam bem abaixo do limite: o p95 fica em cerca de 62 ms, sem erros.

Quando um item viraliza, o cache responde a quase toda requisição dos itens populares, então o pico quase não chega à busca. O p95 cai para cerca de 18 ms (a maioria das respostas vem direto do Redis), sem erros.

Cada metade cobre um teste, e cada uma sozinha falha no outro:

- Shards sem cache: um Qdrant com 4 shards e sem Redis (US$ 2.079) passa na promoção, mas quando o item viraliza o shard dele transborda e cerca de 10,2% das requisições falham. Mesmo 16 shards (US$ 5.199, acima do orçamento) ainda falham cerca de 4,4%: o shard do item viral continua sendo um shard só.
- Cache sem shards: um Qdrant com 1 shard mais o Cache Redis (US$ 1.348) passa no teste viral, mas a cauda longa da promoção dá falha de cache e cerca de 41,5% das requisições falham.

Para o desafio de custo, a busca por prova não encontrou nada abaixo de 89% do custo do design de referência (US$ 1.431): a única GPU é quase metade da conta e não pode ser dividida, e a busca e o cache já são pequenos. Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um Qdrant com 1 shard, sem cache, e os mesmos App Servers e GPU do Triton. Ela custa cerca de US$ 1.299 e passa em "Um dia normal": seu único shard fica cerca de 66% ocupado, e o p95 é de cerca de 70 ms sem erros.

Quando uma promoção triplica o tráfego, 1.800 buscas por segundo encontram um shard que termina no máximo cerca de 1.000. A fila dele enche, e as requisições que a encontram cheia são recusadas: cerca de 49,8% das requisições falham. A GPU do classificador, o card mais caro, nunca as vê.

Quando um item viraliza, o mesmo shard solitário recebe o pico inteiro, e cerca de 64,1% das requisições falham.

A questão é esta: em um pipeline de recuperar e depois reordenar, a recuperação é um servidor como outro qualquer, e falha de duas maneiras diferentes. Tráfego demais no total precisa de mais shards. Tráfego demais para uma chave precisa da resposta em cache, porque uma chave sempre cai no mesmo shard.

## O que o simulador deixa de fora

Ele não julga recomendações: se os 50 vizinhos são os certos (recall), se o classificador os ordena bem e quão atuais estão as listas em cache em comparação com uma lista recém-reordenada não são simulados, e nada aqui diz quantos candidatos ou qual modelo dá boas recomendações. Listas personalizadas (uma por comprador) não são modeladas: todo comprador recebe a mesma lista para um item, e é isso que permite que o cache ajude. O tempo de busca é uma escolha de modelagem (uma fórmula sobre vetores por shard, vizinhos e shards), não uma medição do Qdrant; dimensões dos vetores, memória, construção de índices e atualizações de índices não são simuladas, e o catálogo não cresce durante um teste. Bancos vetoriais reais costumam buscar em todos os shards a cada consulta; aqui as buscas de cada item vão para um shard, e é isso que faz de um item viral um shard quente. O classificador é uma chamada por requisição: ele dá notas aos 50 candidatos como um lote de cerca de 50 tokens. A memória da GPU não é simulada. O preço da GPU é um valor da classe g5.xlarge, e o preço do Vector Database é um valor didático ainda marcado como precisando de fonte.

## Coisas para testar

- Remova o cache e dê 4 shards ao card Qdrant. Rode "Um item viraliza" e veja qual shard enche.
- Mantenha o cache e volte o card Qdrant para 1 shard. Rode "Uma promoção triplica o tráfego": quanto o cache ajuda quando a maioria dos itens é raramente vista?
- Defina o TTL do Cache como 10 s e rode "Um item viraliza". O item viral ainda fica longe da busca?
