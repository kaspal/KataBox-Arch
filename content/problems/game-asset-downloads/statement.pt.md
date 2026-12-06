# Downloads de arquivos de jogos

## O produto

Você cuida do serviço de downloads por trás do launcher de uma loja de jogos. A loja vende cerca de 300 jogos, e os arquivos de cada jogo são divididos em pedaços de 8 MB: 2.000.000 de pedaços, cerca de 16 TB no total. Quando um jogador instala um jogo ou um patch, o launcher primeiro pergunta à sua Update API de quais pedaços o novo build precisa, e depois baixa os pedaços que ainda não tem.

Um pedaço nunca muda depois de publicado. Um patch que corrige um arquivo publica o arquivo corrigido como pedaços novos, com nomes novos (cada nome é um hash dos bytes do pedaço), e o manifesto do novo build aponta para eles. Só os manifestos mudam, e eles ficam em um banco de dados atrás da Update API.

A maioria das noites é tranquila. No dia em que um grande jogo lança um patch, milhões de jogadores começam o mesmo download em poucas horas, e um download que trava é a primeira coisa sobre a qual eles postam.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 11.000 por mês |

## O tráfego

Há dois tipos de requisição:

- **Baixar um pedaço de arquivo** (97% das requisições, 2.910 por segundo). Por cartões de borda opcionais até o armazenamento de objetos, que guarda todos os pedaços. Alguns pedaços, os dos patches mais novos dos jogos mais jogados, são pedidos muito mais vezes que o resto (uma popularidade Zipf de 0,9 sobre os 2.000.000 de pedaços). A resposta pode ser guardada em cache: uma CDN pode servi-la.
- **Verificar atualizações** (3%, 90 por segundo). Por cartões de borda opcionais até a Update API, um App Server, que lê o manifesto do build em um banco de dados. Há cerca de 20.000 manifestos (jogos, plataformas e branches).

O armazenamento de objetos responde a uma leitura em cerca de 50 ms na mediana, com uma cauda mais lenta.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você só vê o nome dele: **Dia de patch**. O seu design precisa passar nos dois.
