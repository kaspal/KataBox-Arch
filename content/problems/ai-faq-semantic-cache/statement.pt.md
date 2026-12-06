# Bot de respostas da central de ajuda

## O produto

A central de ajuda da sua empresa ganha um chatbot. Um cliente digita uma pergunta com as próprias palavras ("como redefino minha senha?", "esqueci minha senha, e agora?") e o bot a responde com um modelo de linguagem hospedado, a Claude API. Cada pergunta enviada ao modelo custa tokens, e sua conta tem um limite de tokens por minuto. Mas a maioria das perguntas não é nova: muita gente pergunta a mesma coisa com palavras um pouco diferentes. Seu trabalho é reservar o modelo para as perguntas que ele realmente precisa responder.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 12 requisições/s |
| Latência p95 | 5.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 53.000 por mês |

## O tráfego

- **Fazer uma pergunta à central de ajuda** (95%). A requisição pode passar por um card de borda, chega aos seus App Servers, pode ler um cache (cache-aside), e em uma falha de cache o App Server chama o modelo e coloca a resposta no cache. Há cerca de 100.000 formas distintas de escrever as perguntas, e algumas redações exatas são muito mais comuns que outras (uma popularidade Zipf de 0,9). Cerca de 60% dessas perguntas são quase repetições: uma pergunta com o mesmo significado já foi feita antes.
- **Perguntar sobre o assunto de que todo mundo está falando** (5%). A mesma rota. Em um dia normal esse é um assunto pequeno, mas os clientes que perguntam sobre ele escrevem de cerca de 50.000 formas diferentes, e 95% deles querem dizer o mesmo que uma pergunta anterior.

Uma pergunta envia cerca de 500 tokens ao modelo (900 no p95: a pergunta, as instruções e os artigos de ajuda) e recebe cerca de 120 de volta (250 no p95). Seu card Model Inference é a Claude API com os valores padrão: suas velocidades, um Limite de requisições por minuto de 4.000 e um Limite de tokens por minuto de 400.000. Esses limites são o nível da sua conta e você não pode aumentá-los para este lançamento (o simulador os aplica a todo card Claude API (o Inspector os mostra, somente leitura)), e as respostas são necessárias enquanto o cliente espera, então o Modo da API fica em Tempo real. Uma chamada acima de um limite é recusada com um 429 e conta como uma requisição com falha. O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Uma pergunta viraliza: o triplo do tráfego** e **O pico da noite, e um nó de cache reinicia**. Seu design precisa passar nos três.
