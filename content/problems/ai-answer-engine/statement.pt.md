# Motor de respostas web

## O produto

Você opera um motor de respostas web. Alguém digita uma pergunta e, em vez de dez links, recebe uma resposta curta e escrita, com suas fontes. Por trás de cada resposta há um pipeline: uma busca por palavras-chave no índice da web, um embedding da pergunta, uma busca pelos trechos mais próximos em significado e um modelo de chat hospedado que escreve a resposta a partir do que foi encontrado. O motor é popular, então os limites por minuto do modelo de chat e sua conta de tokens são as duas coisas que podem pará-lo. As respostas são as mesmas para todos que fazem a mesma pergunta e, quando estoura uma notícia, muita gente faz a mesma pergunta ao mesmo tempo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 200 requisições/s |
| Latência p95 | 10.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 3.300.000 por mês |

## O tráfego

- **Fazer uma pergunta ao motor de respostas** (100%). A requisição pode passar por cards de borda (uma CDN, um Load Balancer) e chega aos seus App Servers. O App Server pode ler um cache primeiro (cache-aside). Em uma falha de cache, ele procura a pergunta no índice da web (um card Search Index), gera o embedding dela (um card Model Inference com Tipo de modelo "Embeddings"), pede a um Vector Database os 20 trechos mais próximos e envia a pergunta, com o que encontrou, ao modelo de chat (um card Model Inference com Tipo de modelo "Chat (geração de texto)"). A resposta vai para o cache no caminho de volta.

Há cerca de 20 milhões de perguntas distintas, e algumas são digitadas muito mais vezes que outras (uma popularidade Zipf de 0,95): as pessoas as escolhem nas sugestões da caixa de busca, então uma pergunta popular chega palavra por palavra. Cerca de um quarto de todas as perguntas quer dizer o mesmo que uma anterior, com outras palavras. Uma resposta com suas fontes tem cerca de 4 KB. O índice vetorial guarda 100 milhões de trechos.

Uma pergunta envia cerca de 1.500 tokens ao modelo de chat (2.500 no p95: a pergunta, as instruções e os trechos encontrados) e recebe cerca de 250 de volta (500 no p95). O modelo de chat é a Claude API no tier da sua conta: um Limite de requisições por minuto de 16.000 e um Limite de tokens por minuto de 30.000.000. Você não pode subir esse tier neste trimestre (o simulador os aplica a todo card Claude API (o Inspector os mostra, somente leitura)), e alguém está esperando cada resposta, então o Modo da API fica em Tempo real. Uma chamada acima de um limite é recusada com um 429 e conta como requisição com falha.

Mais duas regras:

- **Atualidade.** As notícias mudam as respostas, então uma resposta pode ser servida de um cache (um card Cache ou uma CDN) por no máximo 10 minutos: um TTL de 600 s ou menos.
- **Paciência.** Uma resposta leva segundos para ser escrita, então o Timeout do Web client é de 20.000 ms. Mantenha-o.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Estoura uma notícia: todo mundo faz as mesmas poucas perguntas** e **O pico da noite dura quatro minutos**. Seu design precisa passar nos três.
