## 1

Conte o que chega ao modelo de chat. A 200 perguntas por segundo, quantas requisições por minuto são, e quão perto isso está do limite de 16.000? Depois pense em um teste com duas ou três vezes o tráfego que dura mais de um minuto. Quais perguntas o modelo realmente precisa responder?

## 2

Perguntas populares chegam palavra por palavra, e uma resposta pode ser reutilizada por 10 minutos. Um cache com a pergunta exata como chave, na frente de todo o pipeline, responde toda repetição dentro dessa janela sem busca, sem embedding e sem chamada ao modelo. Quanto mais quentes ficam as perguntas, mais ele responde. Buscar por significado só pega o quarto das perguntas que são quase repetições, por mais quente que o assunto esteja.

## 3

Use um AWS ALB na frente de 8 App Servers Go com uma Concorrência por instância de 512 (cada um segura seu slot durante a resposta inteira). Leia primeiro um Cache Redis: Modo "Chaves exatas", seus 2 GB padrão e um TTL de 600 s. Em uma falha de cache, consulte um Search Index Elasticsearch com os valores padrão, gere o embedding no NVIDIA Triton com Tipo de modelo "Embeddings" e uma Velocidade do prompt de 50.000 tokens/s, busque em um Vector Database Qdrant com 2 shards e 100 milhões de vetores, e responda com a Claude API nos limites da conta (16.000 requisições e 30.000.000 tokens por minuto).
