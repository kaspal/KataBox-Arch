# Pergunte à documentação (RAG)

## O produto

Você cuida do assistente de ajuda de uma grande plataforma para desenvolvedores. Um usuário digita uma pergunta, e o assistente responde com base na documentação da própria plataforma, nos tópicos do fórum e nos tickets de suporte: um bilhão de trechos curtos no total. Cada pergunta passa por três etapas. Um modelo de embeddings transforma a pergunta em um vetor. Uma busca vetorial encontra os 100 trechos mais próximos dele. Um modelo de chat lê a pergunta e esses trechos e escreve a resposta, transmitida palavra por palavra. Os usuários julgam o assistente pela rapidez com que as primeiras palavras aparecem, então o tempo até o primeiro token importa mais do que o tempo até o último.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 150 perguntas/s |
| Tempo até o primeiro token, p95 | 2.000 ms ou menos |
| Latência p95 (a resposta inteira) | 8.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 20.000 por mês |

## O tráfego

- **Fazer uma pergunta** (100%). A requisição pode passar por um balanceador de carga e chega aos seus App Servers. O App Server chama três coisas em ordem e mantém seu slot até a resposta terminar: um cartão de Inferência de modelo com o tipo de modelo "Embeddings", um Banco de dados vetorial e um cartão de Inferência de modelo com o tipo de modelo "Chat (geração de texto)". O prompt (a pergunta mais os trechos encontrados) tem cerca de 1.200 tokens em média, 2.000 no p95. A resposta tem cerca de 150 tokens em média, 300 no p95.

O índice guarda um bilhão de vetores: defina "Vetores (milhões)" como 1.000 nos seus cartões de Banco de dados vetorial. Cada busca pede os 100 vizinhos mais próximos. No simulador, uma busca demora mais quanto mais vetores cada shard guarda e quanto mais vizinhos ela pede, e cada shard executa 16 buscas ao mesmo tempo. Com 1.000 milhões de vetores em um único shard, uma busca leva cerca de 70 ms.

O tempo até o primeiro token conta do momento em que a pergunta chega até o modelo de chat enviar seu primeiro token, então inclui o embedding, a busca vetorial e qualquer espera em fila pelo caminho. Os clientes esperam até 15 s por uma resposta.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê apenas os nomes: **As perguntas dobram por 30 s** e **Um nó de busca vetorial é perdido no dia do lançamento**. Seu design precisa passar nos três.
