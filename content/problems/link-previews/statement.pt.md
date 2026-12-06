# Prévias de links

## O produto

Você mantém o backend de um app de chat para equipes. Quando alguém publica um link, o chat mostra um pequeno card embaixo dele: o título da página, uma descrição curta e uma imagem. Para montar esse card, o seu Unfurl Service busca a página do link e lê as suas tags. Os mesmos links são publicados de novo e de novo: uma notícia, uma nota de versão, um meme que circula por todas as equipes. Uma prévia de uma hora atrás não tem problema. Uma prévia também é opcional: se um site não responde, a mensagem aparece com um link simples. O que não está bem é um chat em que mensagens com links travam, ou falham, porque algum site está lento.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 | 1.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 500 por mês |

## O tráfego

- **Mostrar uma prévia de um link publicado** (100%). A requisição pode passar por um load balancer e chega aos seus App Servers. Eles podem ler a prévia de um cache (cache-aside). Em caso de falha de cache, o App Server busca o site do link, e a resposta dele preenche o cache. Buscar o site é opcional: se a chamada falha ou o App Server para de esperar por ela, a mensagem aparece sem prévia, e isso não é um erro. Há 2 milhões de links diferentes, e alguns populares recebem uma grande parcela das publicações (uma popularidade Zipf de 1,1). Uma prévia tem cerca de 2 KB.

Os sites dos links respondem em cerca de 200 ms na mediana, com uma cauda lenta que chega a 1.500 ms no p99. Um App Server mantém o seu slot durante toda a busca, a não ser que desista da chamada antes.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma tarde movimentada**: o tráfego acima, no pico.

Outro teste é oculto, e você vê apenas o nome: **Os sites dos links travam por 30 s**. O seu design precisa passar nos dois.
