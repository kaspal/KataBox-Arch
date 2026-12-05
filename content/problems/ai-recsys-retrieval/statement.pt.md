# Recomendações: recuperar e depois reordenar

## O produto

Você cuida da faixa "talvez você também goste" nas páginas de item de uma grande loja online. O catálogo tem 5 milhões de itens, e cada um tem um vetor de embedding em um índice vetorial. Quando um comprador abre a página de um item, seu serviço encontra os 50 itens cujos vetores estão mais próximos do vetor desse item (recuperação), depois envia esses 50 candidatos a um pequeno modelo classificador que lhes dá notas para esta loja, e os devolve na nova ordem (reordenação). A lista pronta de um item tem cerca de 2 KB, e é a mesma para todo comprador que abre esse item.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 600 requisições/s |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 3.000 por mês |

## O tráfego

- **Mostrar "talvez você também goste" para um item** (100%). A requisição pode passar por um load balancer e chega aos seus App Servers. O App Server pode primeiro procurar o item em um Cache (cache-aside: um acerto devolve a lista guardada e encerra a requisição; uma falha de cache segue adiante, e a lista pronta preenche o cache). Em uma falha de cache ele chama um Vector Database e depois um card Model Inference com o tipo de modelo "Classificador". A entrada do classificador (o item e seus 50 candidatos) tem cerca de 50 tokens em média, 100 no p95, e ele responde com um token.

A chave da requisição é o item que está sendo visto. A popularidade dos itens é uma cauda longa: alguns itens são muito vistos, mas a maioria dos 5 milhões é vista raramente, então a maioria das requisições é para itens que ninguém mais pediu nos últimos minutos.

Defina "Vetores (milhões)" nos seus cards Vector Database como 5. Toda busca pede os 50 vizinhos mais próximos. No simulador, uma busca demora mais quanto mais vetores cada shard guarda e quanto mais vizinhos ela pede; cada shard roda 16 buscas ao mesmo tempo, e as buscas de um mesmo item sempre vão para o mesmo shard. Com 5 milhões de vetores em um shard, uma busca leva cerca de 15 ms.

Os caches começam aquecidos.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Uma promoção triplica o tráfego** e **Um item viraliza**. Seu design precisa passar nos três.
