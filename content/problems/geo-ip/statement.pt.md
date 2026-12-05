# Geolocalização por IP

## O produto

Você opera um serviço de consulta que diz a outros apps onde fica um endereço IP: o país, a região e a cidade. Servidores de anúncios, verificações de fraude, lojas que escolhem uma moeda e sites que escolhem um idioma o chamam, muitas vezes em toda página que servem. A resposta vem de uma tabela de cerca de 1 milhão de faixas de IP. Ninguém escreve nela enquanto o serviço roda; uma cópia nova chega uma vez por semana. Quem chama espera sua resposta antes de poder fazer qualquer outra coisa, então ela precisa ser rápida, e precisa continuar respondendo quando parte da nuvem some.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 30.000 requisições/s |
| Latência p95 | 40 ms ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.800 por mês |

## O tráfego

Quem chama chega ao serviço por uma borda opcional, como DNS e um Load Balancer, depois um App Server, depois um Cache. Aqui o Cache não é um atalho na frente de um banco de dados: ele guarda a tabela de IP inteira e é o único lugar onde os dados vivem. Há 1 milhão de faixas de IP, e a popularidade delas segue uma curva Zipf 0,8: alguns endereços são consultados com muito mais frequência que outros.

- **Consultar um endereço IP** (100%). O App Server lê a faixa do IP no Cache e devolve a localização.

Você pode colocar cartões em regiões. Quem chama fica fora de todas as regiões.

Nenhum provedor externo está envolvido.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **A hora mais movimentada da semana** e **Uma região apaga**. Seu design precisa passar nos três.
