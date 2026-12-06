# Busca multimodal

## O produto

Você cuida da caixa de busca de um grande marketplace de produtos usados com 100 milhões de anúncios. Os compradores podem digitar o que querem ("poltrona de veludo verde") ou enviar a foto de algo de que gostam. Um único modelo encoder transforma qualquer um dos dois tipos de consulta em um vetor no mesmo espaço das fotos e dos títulos dos anúncios. O seu serviço encontra os 100 anúncios cujos vetores estão mais próximos dele, e depois um pequeno modelo de re-ranking pontua esses 100 em relação à consulta e os devolve na nova ordem. Quase toda consulta é diferente de todas as outras: não há consultas populares que valha a pena guardar em cache.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 150 buscas/s |
| Latência p95 | 700 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Orçamento | US$ 3.400 por mês |

## O tráfego

Os dois tipos de requisição seguem o mesmo caminho. A requisição pode passar por um load balancer e chega aos seus App Servers. O App Server chama um cartão Model Inference com o Tipo de modelo em Embeddings (o encoder), depois um Vector Database, depois um cartão Model Inference com o Tipo de modelo em Classificador (o re-ranker). Um App Server mantém o seu slot durante a requisição inteira.

- **Buscar no catálogo com palavras** (70%). A consulta tem cerca de 20 tokens (60 no p95).
- **Buscar no catálogo com uma foto** (30%). A foto tem cerca de 600 tokens de patches de imagem (1.000 no p95). O re-ranker compara os 100 candidatos com a própria foto, então também lê esses tokens.

Rode os dois modelos no NVIDIA Triton. Uma instância do Triton custa US$ 734 por mês e trabalha em 64 requisições ao mesmo tempo. Uma consulta de texto leva cerca de 10 ms nela; uma foto, cerca de 130 ms.

Defina "Vetores (milhões)" nos seus cartões Vector Database em 100, e mantenha o Tempo de serviço no padrão. Cada busca pede os 100 vizinhos mais próximos. No simulador, uma busca demora mais quanto mais vetores cada shard guarda e quanto mais vizinhos ela pede, e um pouco mais quanto mais shards houver. Cada shard roda 16 buscas ao mesmo tempo, e uma dada consulta sempre vai para o mesmo shard. Com 100 milhões de vetores em um shard, uma busca leva cerca de 48 ms. Cada shard custa US$ 260 por mês.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Compras de fim de ano (×3 o dia todo)** e **A busca por foto viraliza**. O seu design precisa passar nos três.
