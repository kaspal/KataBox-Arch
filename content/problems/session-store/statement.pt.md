# Armazenamento de sessões

## O produto

Você mantém a camada web de um site movimentado onde a maioria das pessoas fica logada. Toda página que elas carregam precisa saber quem elas são, então o app procura a sessão delas antes de renderizar qualquer coisa. Quando alguém faz login, o app cria essa sessão e a guarda. Se a sessão não for encontrada, o usuário é jogado de volta para a página de login, o que parece que o site quebrou. As sessões precisam ser rápidas de ler e continuar lá quando uma máquina falha.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 20.000 requisições/s |
| Leituras | 90% das requisições |
| Latência p95 | 50 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.400 por mês |

## O tráfego

Os dois tipos de requisição seguem o mesmo caminho: um componente de borda, que precisa ser um Load Balancer, depois um App Server, depois o armazenamento de sessões. O armazenamento de sessões é um cartão Cache usado como o lugar onde as sessões ficam, não como um cache na frente de outra coisa: toda requisição precisa dele, e não há banco de dados atrás dele. Há 2 milhões de sessões ativas, de cerca de 2 KB cada.

- **Carregar uma página logada** (90%). O App Server lê a sessão do usuário no armazenamento de sessões.
- **Fazer login** (10%). O App Server escreve uma nova sessão no primário do armazenamento de sessões.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um app server morre** e **O primário do armazenamento de sessões falha**. O seu design precisa passar nos três.
