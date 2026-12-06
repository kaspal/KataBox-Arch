# Solução comentada

## Para onde vai a carga

Cada busca faz três chamadas em sequência: o encoder, a busca vetorial e o re-ranker.

As duas etapas de modelo são baratas por consulta de texto e caras por foto. No Triton uma chamada leva cerca de 5 ms para começar e lê 5.000 tokens por segundo: cerca de 9 ms para uma consulta de texto de 20 tokens, cerca de 125 ms para uma foto de 600 tokens (o re-ranker acrescenta alguns ms pela sua resposta de um token). Com 150 buscas por segundo, 105 consultas de texto mantêm cerca de 1 slot ocupado em cada GPU e 45 consultas por foto, cerca de 6. As fotos são 30% das buscas e cerca de 85% do trabalho das GPUs, e cada GPU ainda fica só cerca de 11% ocupada.

A busca vetorial é a etapa que se esgota primeiro. No simulador uma busca custa os 2 ms de tempo de serviço do cartão, vezes 1 + log2 dos vetores por shard em milhões, vezes √(vizinhos ÷ 10), vezes 1 + 0,15 ln(shards). Com 100 milhões de vetores em um shard e 100 vizinhos: 2 × (1 + 6,6) × 3,2 ≈ 48 ms. Um shard roda 16 buscas ao mesmo tempo, então termina no máximo cerca de 16 ÷ 0,048 ≈ 330 buscas por segundo, menos quando a cauda lenta conta. Nada pode ser guardado em cache na frente dele: as consultas não se repetem.

Os testes ocultos levam a busca além disso:

- **"Compras de fim de ano (×3 o dia todo)"** envia 450 buscas por segundo durante o teste inteiro.
- **"A busca por foto viraliza"** multiplica só as buscas por foto por 6: 270 buscas por foto e 105 de texto por segundo, 375 no total, e cerca de cinco vezes o trabalho normal das GPUs.

## O design de referência

Um AWS ALB envia as buscas para 4 App Servers Go. Eles chamam um cartão NVIDIA Triton com Tipo de modelo Embeddings (1 instância), um Vector Database Qdrant com 3 shards e 100 milhões de vetores, e um cartão NVIDIA Triton com Tipo de modelo Classificador (1 instância).

- **3 shards.** Cada shard guarda cerca de 33 milhões de vetores, então uma busca leva cerca de 2 × (1 + 5,1) × 3,2 × 1,16 ≈ 45 ms, e o cartão tem 48 slots: cerca de 1.070 buscas por segundo. Shards servem sobretudo para dar slots: dividir o índice em três torna cada busca só cerca de 7% mais rápida, mas triplica quantas rodam ao mesmo tempo.
- **4 App Servers** (padrão 2). Um App Server segura o seu slot durante a requisição inteira, cerca de 0,3 s em uma busca por foto. Com 2, os App Servers ficavam cerca de 75% ocupados no teste das fotos; com 4, cerca de 38%.
- **1 instância por cartão de GPU.** Cada GPU fica cerca de 57% ocupada no teste das fotos, o mais pesado para ela. Uma segunda instância acrescentaria US$ 734 por mês por uma folga que ninguém usa.

Custa cerca de US$ 2.553 por mês: US$ 734 por cada cartão Triton, US$ 780 pelos três shards, US$ 280 pelos App Servers e US$ 25 pelo ALB. Em um dia normal o p95 fica em cerca de 409 ms, o índice vetorial fica cerca de 17% ocupado e não há erros.

Durante as compras de fim de ano o índice fica cerca de 50% ocupado, as GPUs cerca de 32%, e o p95 se mantém em cerca de 409 ms sem erros. Quando a busca por foto viraliza, as GPUs ficam cerca de 57% ocupadas e o índice cerca de 42%; o p95 sobe para cerca de 470 ms, porque mais buscas são buscas lentas por foto, e não há erros.

2 shards (US$ 2.293) também passam em todos os testes, com o índice cerca de 78% ocupado durante o teste de fim de ano: funciona, com pouca margem para um dia mais movimentado. Para o desafio de custo, a busca de prova não encontrou nada abaixo de 84% do custo da referência (US$ 2.153). Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

A primeira tentativa é o mesmo design com o Vector Database no padrão de 1 shard. Custa cerca de US$ 2.033 e passa em um dia normal: o único shard fica cerca de 54% ocupado, e o p95 fica em cerca de 417 ms sem erros. As GPUs, quase três quartos da conta, ficam cerca de 11% ocupadas.

Durante as compras de fim de ano, 450 buscas por segundo encontram um shard que termina no máximo cerca de 330. A fila dele enche e as buscas são recusadas: cerca de 37,8% das buscas falham (o shard descarta cerca de 10.200), com um p95 de cerca de 868 ms. Quando a busca por foto viraliza, 375 buscas por segundo fazem o mesmo: cerca de 25,7% falham. As GPUs nunca chegam perto de encher em nenhum dos testes.

A lição é esta: em um pipeline de embedding, recuperação e re-ranking, a etapa mais cara não é necessariamente a que o limita. Neste tamanho, o índice é um servidor com um número fixo de slots de busca, e com consultas que nunca se repetem, mais shards são o único jeito de ter mais slots.

## O que o simulador deixa de fora

Ele não avalia a qualidade da busca: o recall com 100 vizinhos, quão bem um único encoder coloca fotos e palavras no mesmo espaço e se o re-ranker ordena bem os resultados não são simulados. O tempo de busca é uma escolha de modelagem (uma fórmula sobre vetores por shard, vizinhos e shards), não uma medição do Qdrant. Bancos de dados vetoriais reais costumam enviar cada consulta a todos os shards e juntar os resultados; aqui cada consulta vai para um shard. A construção do índice, a memória, a quantização, os filtros (preço, localização) e os anúncios adicionados ou removidos não são simulados. No simulador uma chamada de modelo lê os mesmos tokens em cada etapa de modelo, então o re-ranker lê a foto como o encoder lê.

## Coisas para experimentar

- Defina a referência com 1 shard e rode "Compras de fim de ano (×3 o dia todo)". Veja qual cartão enche.
- Dê à primeira tentativa uma segunda instância nos dois cartões Triton e rode o teste de fim de ano de novo. O que os US$ 1.468 compraram?
- Volte os App Servers para 2 e rode "A busca por foto viraliza". Quão ocupados eles ficam, e por que as buscas por foto seguram os slots por mais tempo?
