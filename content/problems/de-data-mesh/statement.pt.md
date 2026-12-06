# Data mesh entre domínios

## O produto

A sua empresa tem três domínios de negócio, e cada um é dono dos seus dados: Pedidos, Logística e Marketing. Cada domínio carrega os seus próprios eventos (pedidos feitos, pacotes escaneados, cliques em campanhas) e roda os seus próprios dashboards sobre eles. Hoje os três compartilham uma plataforma de dados central: um Stream, um carregador, um Data Warehouse, mantidos por uma equipe central que virou o gargalo de todo mundo.

A empresa está migrando para um data mesh: cada domínio trata os seus dados como um produto, em infraestrutura própria. Você projeta a plataforma. Duas coisas do trimestre passado não devem se repetir: quando o warehouse central caiu para manutenção, todos os dashboards da empresa pararam; e no fechamento do mês, quando os analistas de Marketing rodaram as suas análises de campanhas de um ano inteiro, os dashboards de Pedidos e Logística se arrastaram por uma hora.

Pedidos e Logística são domínios grandes. Marketing é pequeno, exceto no fechamento do mês.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 32 requisições/s: Pedidos e Logística carregam cada um cerca de 7,7 lotes e rodam cerca de 7,7 consultas de dashboard por segundo; Marketing cerca de 0,56 de cada |
| Latência p95 (consultas de dashboard, e cargas até a conclusão) | 2.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Enquanto um warehouse está fora por 30 s | erros até 10% das requisições do teste, disponibilidade de 90% ou mais, p95 até 60 s |
| Cargas perdidas | 0 |
| Orçamento | US$ 7.000 por mês |

## O tráfego

As requisições de cada domínio passam pelo seu próprio serviço. A requisição pode passar por um load balancer e chega a:
- **Pedidos**: o serviço de Pedidos, cards de App Server;
- **Logística**: o serviço de Logística, cards de Serverless;
- **Marketing**: o serviço de Marketing, cards de Microservice.

Para cada domínio:
- **Carregar um lote de eventos** (Pedidos e Logística 24,1% cada, Marketing 1,75%). O serviço publica o lote em um Stream e responde. Um consumidor do Stream (um Data Connector como o Kafka Connect) o carrega em um Data Warehouse. Esta latência é medida até a conclusão: do momento em que o lote é enviado até ele estar no warehouse. Há 1.000.000 de chaves de lote, com probabilidades quase iguais.
- **Rodar uma consulta de dashboard** (Pedidos e Logística 24,1% cada, Marketing 1,75%). O serviço roda em um Data Warehouse uma consulta que varre cerca de 0,05 GB.
- **Marketing: rodar uma análise de fechamento do mês sobre um ano de campanhas** (0,05%, e nenhuma em um dia normal). O serviço de Marketing roda uma consulta que varre cerca de 10 GB.

O Data Warehouse é o Snowflake. Uma carga leva cerca de 300 ms na mediana. Uma consulta gasta cerca de 300 ms antes de ler qualquer dado, mais a sua varredura: uma instância varre 1 GB/s no total, dividido entre as consultas rodando nela, então uma consulta também espera as varreduras à frente dela. Uma análise de fechamento do mês sozinha mantém a varredura de uma instância ocupada por cerca de 10 s. Uma instância roda 8 consultas ou cargas ao mesmo tempo; mantenha **Concorrência por instância em 8** e adicione instâncias para ter mais. O Snowflake cobra uma instância por cada segundo em que ela está ocupada, mais o tempo de Suspender automaticamente após, então um warehouse em uso o dia todo custa o mês inteiro (US$ 1.460 por instância).

Um Stream entrega um registro por partição de cada vez, e um slot do conector segura um lote até ele ser carregado. Quando um warehouse está fora, uma carga falha na hora; o conector tenta de novo mais tarde (1 s, depois 2, 4, até 32 s entre tentativas), e o Stream guarda o lote até ele entrar. Uma consulta de dashboard em um warehouse fora do ar falha.

Os clientes esperam até 60 s por uma resposta (o Timeout deles é de 60.000 ms), porque uma análise de fechamento do mês demora.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico, sem análise de fechamento do mês.

Outros dois testes são ocultos, e você vê apenas os nomes: **Um warehouse fica fora por 30 s** (120 s de duração; o primeiro card de Data Warehouse do seu design cai aos 30 s) e **Fechamento do mês: Marketing analisa um ano de campanhas** (180 s de duração). O seu design precisa passar nos três.
