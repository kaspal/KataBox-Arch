# Reprocessamento em Kappa

## O produto

Você opera o pipeline de eventos de um app de entregas, construído do jeito Kappa: não há camada de lote. Todo evento de pedido entra uma vez em um tópico Apache Kafka que guarda 30 dias de histórico, e um Stream Processor (um job Apache Flink) transforma cada evento em uma linha da tabela de serviço no PostgreSQL, que os dashboards de operações leem. Um evento deveria chegar à tabela em segundos.

Um bug no job calculou errado os tempos de entrega durante um mês. Em uma arquitetura Kappa, a correção não é um job de lote separado: você faz deploy do código corrigido e reprocessa os eventos retidos por ele, de 30 dias atrás até agora, enquanto os eventos ao vivo continuam fluindo. O reprocessamento reescreve as linhas do mês; ninguém espera por nenhum evento reprocessado em particular, mas as linhas ao vivo precisam ficar atualizadas o tempo todo. O jeito óbvio de rodar o reprocessamento é rebobinar o job ao vivo para 30 dias atrás. Decida se é isso que você quer.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 600 eventos/s (300 ao vivo, 300 reprocessados) |
| Latência p95 (veja abaixo) | 5 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Eventos perdidos | nenhum |
| Orçamento | US$ 2.000 por mês |

## O tráfego

- **Processar um evento ao vivo** (50%). A requisição pode passar por um Load Balancer e chega aos seus App Servers (a API de ingestão), que a publicam em um Stream; o consumidor do Stream a processa e grava a linha no banco de dados SQL. Um evento ao vivo é medido pela **conclusão**: do momento em que a API o recebe até a linha dele estar gravada. É isso que diz quão atualizados estão os dashboards.
- **Reprocessar um evento retido (reprocessamento)** (50%). Começa em um card Scheduler, que representa o reprocessamento lendo de volta os eventos retidos do Kafka no seu ritmo: ele publica cada um em um Stream, cujo consumidor o processa com o código corrigido e grava a linha no banco de dados SQL. Um evento reprocessado é medido pela **resposta**: até o Stream dele o receber. Depois disso ele pode esperar.

Então o alvo de p95 vale para a conclusão dos eventos ao vivo e para a confirmação dos reprocessados.

O job é limitado por CPU: um slot do Flink processa cerca de 200 eventos por segundo (definido como "Registros por segundo por slot" = 200), e cada evento depois espera a escrita no PostgreSQL. Uma instância Flink tem 4 vCPUs e roda 4 slots ("Concorrência por instância" = 4); mais slots por instância não processariam mais, então mantenha os dois valores como estão e adicione instâncias ou cards Stream Processor. O Stream entrega um evento por partição de cada vez.

Os eventos reprocessados são os mesmos eventos ao vivo, lidos de novo: nada os marca, então "Ao vivo antes do volume (prioridade)" em um Stream não consegue diferenciá-los.

Planeje para perder um card Stream Processor (um cluster Flink inteiro) a qualquer momento.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma hora normal, com o reprocessamento no ritmo dele**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O pico da noite, com o reprocessamento acelerado a 6 vezes o ritmo dele** e **Um Stream Processor cai durante o reprocessamento**. O reprocessamento inteiro leva dias; um teste vê um ou dois minutos dele. Seu design precisa passar nos três.
