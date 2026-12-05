# Ritmo de gasto de anúncios

## O produto

Você opera os servidores de anúncios de uma plataforma de publicidade. Os anunciantes definem um orçamento diário para cada campanha e esperam que ele seja gasto de forma uniforme ao longo do dia: não esgotado às 10 da manhã, e nunca acima do que combinaram. As ad exchanges enviam requisições aos seus servidores de anúncios o dia todo. Antes de dar um lance por uma campanha, um servidor de anúncios verifica quanto resta do orçamento dela. Quando ele vence e o anúncio é exibido, o preço da impressão precisa ser descontado desse orçamento.

Há 20.000 campanhas ativas, e algumas grandes recebem a maior parte do tráfego. Quando uma grande marca faz um lançamento, uma campanha pode levar quase metade dele.

O orçamento pode ficar um pouco atrás do gasto: um ou dois segundos de atraso significam alguns centavos de gasto excedente. Um atraso de um minuto significa dinheiro de verdade. Algumas impressões são exibidas dentro de apps móveis, e os celulares as informam com atraso, às vezes de muitos segundos. Elas ainda precisam contar contra o orçamento.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 20.000 requisições/s |
| Latência p95 | 50 ms ou menos |
| Latência p99 | 5 s ou menos |
| Gasto tardio | 1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.100 por mês |
| Mensagens perdidas | Nenhuma |

As verificações de orçamento são 96% das requisições, então o p95 é, na prática, a rapidez com que uma verificação é respondida. Os registros de gasto são medidos até o gasto ser descontado do orçamento restante; eles são os 4% mais lentos, então o p99 é, na prática, o quanto o orçamento fica para trás. O gasto tardio é a parcela dos registros de gasto em janelas que chegam depois que sua janela foi fechada de vez, e ficam fora do orçamento.

## O tráfego

As ad exchanges chegam aos seus servidores de anúncios, App Servers, por meio de um load balancer.

- **Verificar o orçamento de uma campanha antes do lance** (96%). O servidor de anúncios lê o orçamento restante da campanha, de um cache ou de um banco de dados.
- **Registrar o preço de uma impressão vencida** (3,6%). O servidor de anúncios ou desconta o preço do orçamento no próprio banco de dados, ou publica o gasto em um broker para um Stream Processor, que soma o gasto por campanha e grava o orçamento restante no armazenamento que as verificações leem. O momento em que cada impressão aconteceu costuma ser 200 ms antes de ela chegar até você, e até 1,5 s no p99.
- **Registrar uma impressão em app informada com atraso** (0,4%). O mesmo, mas o celular a informa com atraso: cerca de 3 s depois de acontecer na mediana, e 20 s no p99.

A popularidade das campanhas segue uma curva Zipf de 1,0 em uma hora normal. Em SQL, a linha de uma campanha fica sempre no mesmo shard.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma hora normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Uma grande marca lança no horário nobre** e **Os celulares voltam a ficar online**. Seu design precisa passar nos três.
