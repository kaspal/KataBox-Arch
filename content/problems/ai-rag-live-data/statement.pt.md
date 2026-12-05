# RAG sobre dados ao vivo (atualidade)

## O produto

O seu marketplace tem um assistente de compras. Um comprador pergunta "este sofá tem em estoque na cor cinza, e quanto custa?" e o assistente responde a partir do catálogo de produtos: gera o embedding da pergunta, encontra os produtos mais próximos em um índice vetorial e faz um modelo de linguagem escrever a resposta a partir deles. O catálogo muda o dia todo: os lojistas mudam preços, níveis de estoque e descrições cerca de 20 vezes por segundo. Uma resposta que cita o preço de ontem é pior do que nenhuma resposta, então uma mudança precisa chegar ao índice do assistente poucos segundos depois de o lojista salvá-la.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 25 requisições/s |
| Latência p95 (perguntas: até a resposta; mudanças: até o novo vetor estar no índice) | 10.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Mudanças perdidas | nenhuma |
| Orçamento | US$ 60.000 por mês |

## O tráfego

- **Um comprador pergunta ao assistente sobre um produto** (20%). A requisição chega aos seus App Servers, que geram o embedding da pergunta com um modelo de embeddings, buscam no índice vetorial (top 20) e chamam o modelo de chat. Uma pergunta envia cerca de 1.000 tokens (1.800 no p95: a pergunta e os produtos encontrados) e recebe cerca de 100 de volta (220 no p95).
- **Um lojista muda o preço, o estoque ou a descrição de um produto** (80%). O App Server escreve a mudança no catálogo de produtos, um banco de dados SQL, e a tela do lojista a confirma no commit. Depois o banco publica a mudança confirmada em um Stream (change data capture). Um consumidor desse Stream gera o embedding do novo texto do produto (cerca de 400 tokens, 800 no p95) e escreve o vetor no índice. O tempo medido vai do momento em que o lojista salva até o vetor ser escrito: é isso que mede o quão atuais são as respostas.

Há cerca de 2 milhões de produtos. O modelo de chat é a Claude API com os valores padrão, exceto que os limites da sua conta são 4.000 requisições e 1.000.000 tokens por minuto (o simulador os aplica a todo cartão Claude API; o Inspector os mostra somente leitura). Os embeddings rodam nas suas próprias GPUs: um cartão de Inferência de modelo Triton com Tipo de modelo "Embeddings". O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um grande lojista importa uma nova tabela de preços: seis vezes as mudanças** e **O stream de mudanças cai por 20 s**. O seu design precisa passar nos três.
