# RAG para muitos inquilinos

## O produto

Você opera um serviço de perguntas e respostas que empresas compram para os próprios documentos. Cada empresa é um inquilino: os funcionários fazem perguntas, e o serviço as responde a partir dos manuais, políticas e tickets daquele inquilino. Uma plataforma compartilhada atende todos. Um modelo de embeddings transforma a pergunta em um vetor, uma busca vetorial encontra os 50 trechos dos documentos daquele inquilino mais próximos dele, e um modelo de chat escreve a resposta a partir deles.

Há cerca de 400 inquilinos pequenos, um inquilino grande (uma rede varejista) e um inquilino médio cujos desenvolvedores chamam o serviço a partir de scripts. O inquilino grande está prestes a mover todos os seus times para o serviço, o que vai trazer cerca de quatro vezes o tráfego que ele tem hoje. Os scripts do inquilino médio já mandaram enxurradas antes, e nada os impediu até agora.

O contrato de todo inquilino diz a mesma coisa: uma chave de API pode enviar até 100 perguntas por segundo. Acima disso, o serviço pode recusar perguntas com um HTTP 429.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 100 perguntas/s |
| Tempo até o primeiro token, p95 | 2.000 ms ou menos |
| Latência p95 (a resposta inteira) | 10.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 15.000 por mês |

## O tráfego

- **Uma pergunta do inquilino grande** (20%). Uma chave de API: cerca de 20 perguntas por segundo no pico.
- **Uma pergunta de um inquilino pequeno** (70%). 400 inquilinos, cada um com a própria chave de API, dividem esse tráfego igualmente: cerca de 70 perguntas por segundo no total, bem menos de uma por segundo cada.
- **Uma pergunta do inquilino cujo script inunda** (10%). Uma chave de API: cerca de 10 perguntas por segundo em um dia normal.

Toda pergunta segue o mesmo caminho. Ela pode passar por cartões de borda (um Load Balancer, um Rate Limiter) e chega aos seus App Servers. O App Server chama três coisas em ordem e mantém seu slot até a resposta terminar: um cartão Model Inference com o tipo de modelo "Embeddings", um Vector Database e um cartão Model Inference com o tipo de modelo "Chat (geração de texto)". O prompt (a pergunta mais os trechos encontrados) tem cerca de 1.500 tokens, 3.000 no p95. A resposta tem cerca de 200 tokens, 400 no p95.

Os documentos de todos os inquilinos somam 500 milhões de vetores: defina "Vetores (milhões)" nos seus cartões Vector Database em 500. No simulador, uma busca demora mais quanto mais vetores cada shard guarda e quanto mais vizinhos ela pede, e cada shard roda 16 buscas ao mesmo tempo. Com 500 milhões de vetores em um shard e 50 vizinhos, uma busca leva cerca de 45 ms.

No simulador, as perguntas de todos os inquilinos são espalhadas pelos mesmos cartões: você não pode reservar um cartão para um inquilino. O que você pode fazer por inquilino é limitá-lo. Um Rate Limiter mantém um token bucket para cada chave de API: o Limite dele é perguntas por segundo por chave, e a Rajada é quantas uma chave pode enviar de uma vez. Uma pergunta que ele recusa recebe um 429. Para o inquilino grande e os pequenos isso é um erro; para o inquilino cujo script inunda, uma recusa acima do contrato é o que deve acontecer, então conta como sucesso.

O tempo até o primeiro token conta do momento em que a pergunta chega até um modelo enviar o primeiro token. Os clientes esperam até 15 s por uma resposta: defina o Timeout do cliente web em 15.000 ms.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **O inquilino grande traz todos os seus times** e **O script de um inquilino inunda o serviço**. Seu design precisa passar nos três.
