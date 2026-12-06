# Analistas às 9 da manhã

## O produto

Sua empresa tem cerca de 300 analistas, e todos consultam o mesmo data warehouse Snowflake por uma ferramenta de BI. Eles não abrem um dashboard compartilhado: cada um escreve suas próprias perguntas ad hoc ("receita por região para esta campanha", "churn dos clientes que se cadastraram em março"), então quase nenhuma consulta é igual a outra. Todo mundo começa às 9 da manhã, e o warehouse precisa dar conta.

A equipe de ciência de dados trabalha no mesmo warehouse a partir de notebooks. As consultas de exploração dela são diferentes: cada uma varre o histórico inteiro. Em um dia normal elas são raras, mas quando a equipe começa uma nova investigação, muitas chegam ao mesmo tempo. Os analistas não podem esperar porque um notebook está ocupado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 12 consultas/s |
| Latência p95 | 2 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 11.500 por mês, avaliado em uma hora normal de trabalho |

## O tráfego

- **Rodar uma consulta ad hoc pela ferramenta de BI** (99,98%). A consulta vai para o servidor da ferramenta de BI (um App Server), que a roda em um Data Warehouse. Cada consulta varre 0,1 GB. Só 5% repetem uma consulta anterior, então o Cache de resultados do warehouse responde poucas delas.
- **Rodar uma consulta pesada de exploração a partir de um notebook** (0,02%, cerca de uma a cada 7 minutos). A consulta vai para o gateway de notebooks (um Microservice), que a roda em um Data Warehouse. Cada consulta varre 60 GB.

Os analistas e os notebooks esperam até 120 s por uma resposta: defina o Timeout do Client como 120.000 ms.

## O warehouse

A empresa roda o Snowflake no tamanho X-Small. No card Data Warehouse:

- **Instâncias** são os clusters do warehouse. Cada cluster roda **Concorrência por instância** = 8 consultas ao mesmo tempo; mais consultas esperam na fila do warehouse, e quando a fila está cheia, o warehouse as recusa.
- Uma consulta leva o **Overhead por consulta** (300 ms) mais a sua varredura à **Taxa de varredura por consulta** (1 GB/s): cerca de 0,4 s para uma consulta ad hoc e cerca de 60 s para uma consulta de exploração. Os clusters dividem sua taxa de varredura entre as consultas que rodam ao mesmo tempo: um warehouse varre no máximo clusters × 1 GB/s no total, e uma única consulta nunca mais rápido que 1 GB/s.
- Concorrência, taxa de varredura e overhead vêm com o tamanho, então mantenha-os em 8, 1 GB/s e 300 ms. Para rodar mais consultas ao mesmo tempo, ou varrer mais GB por segundo, adicione clusters.
- Cada cluster custa US$ 1.460 por mês se rodar o tempo todo. O warehouse só é cobrado enquanto trabalha: depois de **Suspender automaticamente após** (60 s) sem nenhuma consulta, ele para de cobrar até a próxima consulta chegar.

## Os testes

O simulador reduz a escala do tempo: um pico que dura meia hora na vida real dura 40 s aqui, e uma tarde de exploração dura 2 minutos.

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma hora normal de trabalho**: o tráfego dos analistas acima, no pico; nenhuma consulta de exploração chega nele.

Mais dois testes são ocultos, e você vê só os nomes: **9 da manhã: quatro vezes as consultas por 40 s** e **A equipe de ciência de dados começa a explorar o histórico inteiro**. Seu design precisa passar nos três.
