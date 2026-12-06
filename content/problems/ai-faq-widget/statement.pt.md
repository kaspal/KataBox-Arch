# Widget de perguntas com IA para 1.000 sites

## O produto

Sua empresa vende um pequeno widget "Pergunte para nós". Um cliente adiciona uma tag de script ao site dele, e uma bolha de chat aparece em todas as páginas; os visitantes digitam uma pergunta e recebem uma resposta escrita por um modelo de linguagem hospedado, a partir do próprio FAQ daquele site. Cerca de 1.000 sites usam o widget, de pequenas lojas a um grande varejista. Todos os sites compartilham a sua única conta do modelo, com um único limite de tokens por minuto. Se um site consumir esse limite, o widget quebra em todos os outros.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 200 requisições/s |
| Latência p95 | 5.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 36.000 por mês |

## O tráfego

- **Carregar o script do widget em uma página** (93,75%). Toda visualização de página em todo site carrega o script do widget e as configurações do site: cerca de 40 KB, um arquivo por site, o mesmo para todo visitante. A requisição pode passar por um card de borda e é respondida pelo Object Storage.
- **Um visitante faz uma pergunta em um dos sites** (5%). Perguntas de 998 dos sites, cada um com sua própria chave de site. A requisição pode passar por um card de borda, chega aos seus App Servers, pode ler um cache (cache-aside) e, em uma falha de cache, o App Server chama o modelo e coloca a resposta no cache. Somando todos os sites, há cerca de 200.000 formulações distintas, e cerca de 60% das perguntas querem dizer o mesmo que uma anterior.
- **Um visitante faz uma pergunta no site com mais tráfego** (1%). A mesma rota, a partir da chave de site do grande varejista. No pico, ele sozinho envia cerca de 2 perguntas por segundo, e são visitantes reais.
- **Um script envia perguntas inventadas pelo widget de um site** (0,25%). A mesma rota, a partir de mais uma chave de site. As perguntas dele são aleatórias e quase nunca se repetem. Essas requisições são abuso: recusá-las não tem problema.

Uma pergunta envia cerca de 400 tokens ao modelo (800 no p95: a pergunta, as instruções e o FAQ do site) e recebe cerca de 80 de volta (160 no p95). O seu card Model Inference é a Claude API com os valores padrão: um Limite de requisições por minuto de 4.000 e um Limite de tokens por minuto de 400.000. Esses limites são o tier da sua conta e você não pode aumentá-los (o simulador os aplica a todo card Claude API; o Inspector os mostra somente para leitura). Uma chamada acima de um limite é recusada com um 429 e conta como requisição com falha. O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Um script inunda o widget de um site com perguntas inventadas** e **A hora de mais tráfego: todos os sites recebem 1,5 vez os visitantes**. Seu design precisa passar nos três.
