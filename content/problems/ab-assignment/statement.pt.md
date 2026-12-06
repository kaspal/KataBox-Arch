# Atribuição de testes A/B

## O produto

Você cuida da plataforma de experimentos de um grande site de compras. As equipes de produto testam mudanças com usuários reais: metade deles vê o novo botão de finalizar compra, metade vê o antigo. Cada página que o site serve primeiro pergunta ao seu serviço em qual variante de cada experimento em andamento esse usuário está, e a página espera a resposta. Um usuário precisa receber a mesma variante em toda visualização de página, senão os números do experimento não significam nada. Cada página também registra o que o usuário viu: uma exposição. O navegador junta as exposições e as envia em lotes, e a equipe de dados as analisa depois no data lake. Uma exposição perdida deixa os resultados errados, mas ninguém precisa dela no mesmo segundo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 10.000 requisições/s |
| Latência p95 | 100 ms ou menos |
| Latência p99 | 1.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.200 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

- **Escolher as variantes de uma visualização de página** (98%). A requisição pode passar por um load balancer e chega aos seus App Servers. Eles podem ler a atribuição salva do usuário em um banco de dados SQL ou NoSQL. Não precisam: um App Server também pode calcular a variante sozinho, fazendo o hash do id do usuário com o id do experimento para cair em um bucket, usando regras de experimento que mantém em memória. As regras mudam algumas vezes por dia; um card Config (LaunchDarkly, AWS AppConfig ou Unleash) pode entregá-las aos App Servers, ao lado do caminho da requisição, não nele. Há 5 milhões de usuários ativos.
- **Registrar um lote de exposições** (2%). Um lote de cerca de 16 KB chega aos seus App Servers. Se um App Server o entrega a um stream ou a uma fila, um Worker o pega e o grava no seu armazenamento. Sem stream nem fila, o próprio App Server o grava, e a resposta espera por isso. O armazenamento pode ser uma Lakehouse Table (onde a equipe de dados trabalha) ou um banco de dados SQL ou NoSQL. A latência é medida até o lote ficar armazenado.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais três testes são ocultos, e você vê só os nomes: **Um grande lançamento: 2,5 vezes o tráfego por 30 s**, **O banco de dados cai por 20 s** e **A tabela do lake fica lenta por 20 s**. Seu design precisa passar nos quatro.
