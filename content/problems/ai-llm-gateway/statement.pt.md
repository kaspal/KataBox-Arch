# Gateway de LLM para muitas equipes

## O produto

Você lidera a equipe de plataforma de uma empresa onde dez equipes de produto criam funcionalidades sobre um grande modelo de linguagem. Ninguém tem a própria chave do provedor: toda equipe chama o modelo por meio de um único gateway LiteLLM compartilhado, com a própria chave de API, e o gateway encaminha as chamadas para uma única conta da empresa na Claude API. Essa conta tem um limite rígido de 4.000 requisições e 400.000 tokens por minuto. Quando a conta passa disso, o provedor recusa chamadas com um HTTP 429, e não importa qual equipe gastou os tokens: as chamadas de todo mundo são recusadas.

Cada equipe concordou com uma cota de 55.000 tokens por minuto. Uma das equipes às vezes roda um script em lote contra o gateway, e nada a impediu até agora.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 8 requisições/s |
| Latência p95 (a resposta inteira) | 5.000 ms ou menos |
| p95 do tempo até o primeiro token | 1.500 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 54.000 por mês |

## O tráfego

- **Um chat completion de uma equipe** (90%). Nove equipes, cada uma com a própria chave de API, dividem esse tráfego por igual.
- **Chamadas da equipe que inunda** (10%). A décima equipe, com uma chave de API. Em um dia normal ela envia tanto quanto qualquer outra equipe.

Uma requisição típica envia cerca de 400 tokens de prompt (1.000 no p95) e recebe cerca de 60 tokens de volta (120 no p95); as longas puxam a média um pouco para cima. Cada requisição passa por um Load Balancer e pelo API Gateway (e por qualquer Rate Limiter que você puser no caminho), depois um App Server chama o cartão de Inferência de modelo e espera a resposta inteira. No simulador, um cartão de gateway repassa requisições mas não consegue chamar um modelo sozinho, então o App Server representa o worker do gateway que faz a chamada ao provedor.

O "Limite de requisições por minuto" e o "Limite de tokens por minuto" do cartão de Inferência de modelo são os limites da sua conta com o provedor, 4.000 e 400.000: o simulador os aplica a todo cartão Claude API (o Inspector os mostra, somente leitura).

Um Rate Limiter mantém um token bucket para cada chave de API. A Contagem dele diz o que o bucket conta: Requisições, ou Tokens (prompt + resposta). Com Tokens, cada requisição tira do bucket os tokens de prompt e de resposta, o Limite é de tokens por segundo por chave, e a Rajada é quantos tokens uma chave pode gastar de uma vez. Uma requisição que ele recusa recebe um 429. Para as nove equipes comuns isso é um erro; para a equipe que inunda, uma recusa é exatamente o que deve acontecer, então conta como sucesso.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma equipe roda um script que inunda o gateway** e **Um nó do gateway se perde**. O seu design precisa passar nos três.
