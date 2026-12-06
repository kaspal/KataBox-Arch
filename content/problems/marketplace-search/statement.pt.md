# Busca em um marketplace

## O produto

Você mantém a caixa de busca de um marketplace. Os compradores digitam o que querem e esperam uma página de anúncios correspondentes na hora. Os vendedores editam os anúncios o dia todo, mudando preços, fotos e estoque, e um comprador deve encontrar a nova versão logo depois de ela ser salva. Os anúncios ficam em um banco de dados relacional, que é a fonte da verdade, mas um banco relacional é um mecanismo de busca ruim, então as buscas são servidas a partir de um índice de busca mantido em sincronia com ele. Algumas consultas são digitadas com muito mais frequência que as demais.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 5.000 requisições/s |
| Leituras | 95% das requisições |
| Latência p95 (atualizações medidas até concluir) | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.400 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

Compradores e vendedores chegam à Search API, um App Server, normalmente por meio de um Load Balancer.

- **Buscar anúncios** (95%). O App Server pode consultar um Cache primeiro, e senão pergunta ao mecanismo de busca. Há 200.000 consultas distintas, cada resposta com cerca de 8 KB, e a popularidade delas segue uma curva Zipf 1,1: um pequeno grupo de consultas compõe a maioria das buscas.
- **Atualizar um anúncio** (5%). O App Server escreve o anúncio no banco de dados primário. Depois o banco publica a mudança confirmada em um stream (change data capture), um Worker a pega do stream e a escreve no índice de busca. A latência é medida até a conclusão: até o índice de busca ter a mudança, não só até o App Server responder.

Nenhum provedor externo está envolvido.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma reindexação no horário de pico** e **Todo mundo busca a mesma coisa**. O seu design precisa passar nos três.
