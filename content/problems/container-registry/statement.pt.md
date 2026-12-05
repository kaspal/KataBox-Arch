# Registro de contêineres

## O produto

A sua empresa opera o próprio registro de contêineres. Jobs de CI enviam imagens novas para ele, e 3.000 nós do cluster baixam imagens dele para iniciar contêineres. Uma imagem é uma lista de camadas, e cada camada é guardada como um blob nomeado pelo hash do seu conteúdo (o digest dela). Um blob nunca muda: uma versão nova de uma camada é um blob novo com um nome novo. Os nós buscam os blobs em pedaços de 16 MB.

Para baixar uma imagem, um nó primeiro pergunta ao registro para qual manifesto uma tag como `api:prod` aponta. As tags mudam de lugar, então essa resposta pode mudar a qualquer momento. Depois o nó busca todos os pedaços de todas as camadas que o manifesto lista.

A maioria dos dias é tranquila. Então uma equipe implanta uma imagem nova na frota inteira, e todos os nós querem as mesmas camadas novas no mesmo momento.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico em um dia normal | 600 requisições/s |
| Latência p95 (até um pedaço começar a chegar) | 300 ms ou menos |
| Taxa de erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 3.600 por mês |

## O tráfego

Há três tipos de requisição:

- **Baixar um pedaço de camada** (80%, 480 por segundo). A requisição passa por cards de borda opcionais até a API do registro, que lê o pedaço do Object Storage. O registro guarda 3.000.000 de pedaços (cerca de 48 TB). Algumas imagens são muito mais populares do que outras (Zipf 0,9). Um pedaço é nomeado pelo digest e nunca muda, então a resposta pode ir para cache.
- **Resolver uma tag para um manifesto** (17%, 102 por segundo). A API do registro procura a tag em um banco de dados. Há 200.000 tags (Zipf 0,9). A resposta muda quando uma tag muda de lugar, então ela não pode ir para cache.
- **Enviar um pedaço de camada** (3%, 18 por segundo). Um job de CI envia um pedaço. A API do registro o grava no Object Storage e o registra em um banco de dados.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia de trabalho normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas o nome dele: **3.000 nós implantam uma imagem nova**. O seu design precisa passar nos dois.
