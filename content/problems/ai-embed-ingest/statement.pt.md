# Ingestão de embeddings

## O produto

Você mantém a busca por trás de um produto de central de ajuda. Seus clientes adicionam os próprios documentos (artigos, manuais, políticas), e os usuários deles depois buscam neles pelo significado, não só pelas palavras exatas. Para tornar um documento pesquisável, o seu backend envia o texto dele para uma API de embeddings hospedada, recebe um vetor de volta e o guarda em um banco de dados vetorial. Você não roda o modelo: paga por token, e a sua conta só pode enviar um certo número de requisições e tokens por minuto. Ninguém fica esperando na tela por um documento, mas um documento deve aparecer na busca logo depois de ser adicionado, e nunca pode sumir em silêncio.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 5 documentos/s |
| Latência p95 até concluir | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 28.000 por mês |
| Mensagens perdidas | Nenhuma |
| Mensagens na fila de mensagens mortas | Nenhuma |

## O tráfego

Há um tipo de requisição.

- **Adicionar um documento** (100%). O upload chega aos seus App Servers, talvez por meio de um componente de borda. Depois, o texto do documento vai para um cartão de Inferência de modelo com o Tipo de modelo em Embeddings, e o vetor que ele devolve é escrito em um Banco de dados vetorial. O App Server pode fazer essas chamadas ele mesmo, ou publicar o documento em um broker para que um Worker as faça.

Um documento que acaba em uma Fila de mensagens mortas (DLQ) é guardado, mas nunca chega à busca, então o avaliador o conta: nenhum é permitido.

A latência é medida até a conclusão: desde o momento em que o upload chega até o vetor ficar guardado. Um documento típico tem cerca de 500 tokens; um em cada vinte passa de 1.500 tokens. Por causa desses longos, a média é de cerca de 625 tokens.

A API de embeddings é a variante OpenAI API. Deixe o Tempo até o primeiro token (890 ms) e a Velocidade do prompt (5.000 tokens por segundo) como estão: eles descrevem o provedor, não o seu design. Os limites da sua conta são **3.000 requisições por minuto** e **600.000 tokens por minuto**. Eles não são uma escolha de design: o simulador os aplica a todo cartão OpenAI API (o Inspector os mostra, somente leitura). Uma chamada acima de um limite é recusada com um erro de limite de taxa (um HTTP 429). Use o Modo da API Tempo real: a API em lote devolve os resultados horas depois, muito além da meta de 30 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um cliente importa o arquivo dele (×10 por 45 s)** e **A API de embeddings fica lenta**. O seu design precisa passar nos três.
