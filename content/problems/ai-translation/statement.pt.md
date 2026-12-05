# Serviço de tradução

## O produto

Você cuida de um marketplace online que vende em doze idiomas. Os vendedores escrevem seus anúncios no próprio idioma, e um modelo de linguagem hospedado, a Claude API, os traduz para os compradores. Há dois tipos de trabalho. Textos curtos (o título de um anúncio, um botão, o nome de uma categoria) são traduzidos quando uma página precisa deles, enquanto o comprador espera. A descrição completa de um anúncio novo é traduzida quando o vendedor o publica; ela pode entrar no ar nos outros idiomas algumas horas depois. Os mesmos textos curtos são mostrados a muitos compradores, e um título traduzido para o espanhol hoje continua sendo o título certo em espanhol na semana que vem.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20 requisições/s |
| Latência p95 | 4.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Descrições perdidas | nenhuma |
| Orçamento | US$ 80.000 por mês |

## O tráfego

- **Mostrar um título ou um botão no idioma do comprador** (97%). A requisição pode passar por um card de borda, chega aos seus App Servers, pode ler um cache (cache-aside), e em uma falha de cache o App Server chama o modelo e coloca a resposta no cache. Há cerca de 500.000 textos distintos (cada texto em cada idioma), e alguns são mostrados com muito mais frequência que o resto (uma popularidade Zipf de 1,1). Um texto envia cerca de 150 tokens ao modelo (300 no p95: o texto, as instruções e o glossário da loja) e recebe cerca de 30 de volta (60 no p95). Uma tradução ocupa cerca de 1 KB.
- **Traduzir a descrição de um anúncio novo** (3%). O App Server a publica em uma Queue, e um Worker a pega e chama um card Model Inference. Uma descrição envia cerca de 1.500 tokens (3.000 no p95) e recebe mais ou menos o mesmo tanto de volta. Ela é medida da publicação até estar traduzida. Quando uma chamada falha, a Queue tenta de novo algumas vezes e depois desiste: a descrição se perde.

Sua conta na Claude API permite 10.000 requisições e 450.000 tokens por minuto em tempo real. Esses limites são o nível da sua conta e você não pode aumentá-los (o simulador os aplica a todo card Claude API; o Inspector os mostra, somente leitura). Uma chamada acima de um limite é recusada com um 429. O "Modo da API" de um card pode ser "Lote (mais barato, mais lento)": metade do preço do token e nenhum limite por minuto, mas as respostas voltam horas depois, então ele só serve para trabalho pelo qual ninguém está esperando. O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes: **Uma grande liquidação: quatro vezes o tráfego por 2 minutos** e **Um grande vendedor importa um catálogo: oito vezes os anúncios novos**. O teste de importação mede as descrições até estarem traduzidas, então ele permite um p95 de 60 s. Seu design precisa passar nos três.
