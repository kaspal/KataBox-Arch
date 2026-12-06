# Suspensão automática do warehouse para economizar

## O produto

Uma rede de 400 lojas de material de construção oferece aos seus gerentes de loja um dashboard de vendas: as vendas de ontem, o estoque que está acabando, a semana contra o ano passado. O dashboard tem uma dúzia de blocos, e cada bloco é uma consulta em um Data Warehouse.

Ninguém olha o dashboard o dia todo. Os gerentes o abrem em ondas: quando começa uma reunião regional, cerca de 15 gerentes o abrem em meio minuto, e cada bloco roda a sua consulta. Entre as ondas, ninguém consulta o warehouse. No fechamento do mês, o financeiro e os gerentes de área entram também, e cada onda traz 3,5 vezes as consultas.

Você está escolhendo o warehouse e o seu tamanho. O dashboard precisa continuar rápido em todas as ondas, incluindo o fechamento do mês, e a conta precisa caber no orçamento.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 6 consultas/s durante uma onda (21 no fechamento do mês) |
| Latência p95 | 2 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 780 por mês |

## O tráfego

- **Um bloco do dashboard roda a sua consulta** (100%). A consulta chega ao servidor do dashboard (um App Server), que a roda em um Data Warehouse. Cada consulta varre 0,2 GB. Os gerentes costumam abrir a mesma visão, então metade das consultas repete uma recente, e o Cache de resultados de um warehouse responde a essas sem varrer.

Cada teste é meia hora de uma manhã de trabalho: uma onda de 30 s no começo e outra 15 minutos depois, sem consultas entre elas. O custo mensal conta o mês como se toda meia hora fosse igual ao teste.

## O warehouse

No card de Data Warehouse:

- **Instâncias** são os clusters (ou nós) do warehouse. Cada um roda **Concorrência por instância** = 8 consultas ao mesmo tempo; mais consultas esperam na fila do warehouse, e quando a fila está cheia, o warehouse as recusa.
- Uma consulta leva o **Overhead por consulta** (300 ms) mais a sua varredura na **Taxa de varredura por consulta** (1 GB/s). As instâncias dividem a sua taxa de varredura entre as consultas rodando ao mesmo tempo: um warehouse varre no máximo instâncias × 1 GB/s no total, e uma única consulta nunca mais rápido que 1 GB/s. Mantenha a concorrência, a taxa de varredura e o overhead nos padrões; para varrer mais GB por segundo, adicione instâncias.
- O **Snowflake** custa US$ 1.460 por mês por instância se rodar o tempo todo, mas só é cobrado enquanto trabalha: depois de **Suspender automaticamente após** (60 s por padrão) sem nenhuma consulta, ele suspende e para de cobrar até a próxima consulta acordá-lo. O Snowflake cobra pelo menos um minuto toda vez que retoma, então uma suspensão automática abaixo de 60 s não economiza nada na prática; o simulador não modela esse mínimo, então mantenha 60 s ou mais.
- O **Amazon Redshift** (provisionado) custa US$ 396 por mês por nó e o **ClickHouse** (autogerenciado) US$ 250 por mês por nó. Os dois rodam, e cobram, o tempo todo.

Um App Server Go custa US$ 70 por mês. Os preços são os preços didáticos do registro.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma manhã comum: duas ondas de carregamentos do dashboard**: o tráfego acima.

Outro teste é oculto, e você vê apenas o nome: **Fechamento do mês: 3,5 vezes as consultas em cada onda**. O seu design precisa passar nos dois.
