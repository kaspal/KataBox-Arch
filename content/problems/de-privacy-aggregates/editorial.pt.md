# Solução comentada

## Para onde vão os dados

Duas regras puxam em direções opostas. Os eventos de corrida brutos só podem ser armazenados na UE. Os KPIs do grupo precisam ser armazenados nos EUA. Algo tem que cruzar a fronteira, e a questão é o quê.

Siga um evento de corrida. Ele é publicado em um stream, que o armazena, e gravado no lake, que o armazena de novo. Os dois precisam estar em uma região marcada como `eu`. O warehouse de KPIs precisa estar em uma região marcada como `us`. Então o pipeline bruto fica na UE, o warehouse nos EUA, e a única coisa que pode viajar entre eles é o que a equipe de privacidade liberou: as contagens e somas por cidade e hora, sem nenhum usuário nelas.

Isso decide onde a agregação roda. Se os eventos brutos vão primeiro para os EUA e são agregados lá, a própria cópia quebra a regra, por mais breve que seja o tempo que os EUA a guardam. Se a consolidação roda na UE, ao lado do lake, ela lê os eventos brutos onde eles estão e envia apenas o resultado para o outro lado. Cada uma das suas 150 tarefas lê a sua cidade no lake e grava uma linha de KPIs no warehouse, a um salto de 70 ms.

Depois, o tamanho. Um slot do Stream Processor segura cada evento por cerca de 60 ms, até ele estar no lake. A 1.000 eventos por segundo, isso dá cerca de 60 slots ocupados; no pico da noite, 2.000 por segundo, cerca de 120. Uma instância Flink tem 4 slots, e o stream precisa de pelo menos tantas partições quanto slots ocupados.

## O design de referência

Uma região **eu-central** (Tag de residência `eu`) abriga o pipeline bruto: um AWS ALB, 2 App Servers Go (os coletores), um Stream Apache Kafka com 256 Partições, um Stream Processor Apache Flink com 40 Instâncias (160 slots) e uma Lakehouse Table Apache Iceberg, ligados nessa ordem. Na mesma região, um cartão de Batch Compute Apache Spark on Amazon EMR com 1 instância (4 executores) é ligado com Query ao lake e com Query ao warehouse. Uma região **us-east** (Tag de residência `us`) abriga um AWS ALB, 2 App Servers Go para o dashboard e um Data Warehouse Snowflake com os KPIs. O Client chama os dois ALBs: só o caminho da UE chega a um stream, e só o caminho dos EUA chega ao warehouse, então cada tipo de requisição encontra o seu.

Ele custa cerca de US$ 5.154 por mês: US$ 2.800 do cartão Flink, US$ 1.460 do warehouse, US$ 236 do lake, US$ 175 do nó de Batch, US$ 153 do Kafka, US$ 280 dos quatro App Servers e US$ 50 dos dois ALBs. As props alteradas: as partições do Kafka (6 por padrão) e as instâncias do Flink (2 por padrão) são dimensionadas para o pico da noite; o cartão de Batch tem 1 instância em vez de 4, porque um nó termina a consolidação a tempo.

"Uma tarde normal, com a consolidação de cada hora" roda com p95 de eventos de cerca de 146 ms, sem erros e sem violações de residência. O cartão Flink fica cerca de 39% ocupado durante o teste, e a consolidação termina cerca de 193 s depois de começar, dentro dos seus 300 s. "Pico da noite: o dobro do tráfego por três minutos" mantém o p95 em cerca de 146 ms; a consolidação termina em cerca de 191 s, e não há violações.

Por que 40 instâncias Flink? Com 30 (120 slots), o pico da noite precisa de mais ou menos todos os slots que existem: a fila acumulada cresce e o p95 chega a cerca de 6,4 s. Com 24, chega a cerca de 50 s. 40 deixam no pico cerca de um terço dos slots sobrando.

Para o desafio de custo, um design de prova fica em 62% do custo da referência, abaixo da meta de 65%. Ele mantém as mesmas regiões e a mesma consolidação, grava os KPIs em um Data Warehouse ClickHouse (US$ 250 por mês contra os US$ 1.460 do Snowflake), roda um App Server em cada região e corta o cartão Flink para 31 instâncias (124 slots). Do que ele abre mão é da margem: no pico da noite, quase todos os seus slots ficam ocupados, logo acima das 30 instâncias que falham.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum copia o que o grupo já faz para os seus negócios nos EUA: os coletores da UE encaminham cada evento para o pipeline central do grupo em us-east, onde um stream Kafka, um cartão Flink e um lake bruto alimentam uma consolidação Spark ao lado do warehouse de KPIs. São os mesmos cartões, do mesmo tamanho, então ela custa os mesmos US$ 5.154 por mês. Seu p95 de eventos é de cerca de 217 ms, um pouco mais lento, porque cada publicação atravessa o oceano.

Ela falha em "Uma tarde normal, com a consolidação de cada hora" e em "Pico da noite: o dobro do tráfego por três minutos" do mesmo jeito: Requisições descartadas, por violações de residência. Cada evento bruto é aceito por um stream em us-east e gravado em um lake em us-east, duas violações cada, cerca de mil eventos por segundo. A latência está boa e nada se perde; os dados simplesmente estão no lugar errado. Agregá-los nos EUA depois não desfaz a cópia.

Outras primeiras tentativas:

- **Tudo na UE.** Mover o warehouse para eu-central mantém cada evento bruto na UE, mas o dashboard de KPIs passa a ser servido da UE, contra a regra do grupo: Requisições descartadas nos dois testes.
- **Um stream processor menor.** 30 instâncias Flink passam na tarde normal, mas não no pico da noite (p95 de cerca de 6,4 s), como acima.

## O que o simulador deixa de fora

O simulador verifica onde os dados são armazenados: streams, armazenamentos de dados e caches. Ele não verifica onde os dados são processados. Um cartão Spark em us-east que lê o lake da UE diretamente passa nos testes aqui, com os mesmos números da referência, mas puxa cada evento bruto através da fronteira para agregá-lo; uma regra de privacidade real normalmente proíbe isso também, e é por isso que o enunciado pede que você mantenha o processamento na UE. A saída da consolidação é declarada livre de dados pessoais; na realidade, grupos pequenos ainda podem identificar pessoas (uma corrida em uma cidadezinha às 3 da manhã), e as equipes suprimem ou agregam mais essas células antes de exportar. Todo usuário aqui está na UE, então cada evento vai para os coletores da UE; uma empresa com usuários em vários continentes também precisaria rotear cada evento conforme onde o usuário está. A consolidação lê os eventos da sua cidade em uma única chamada; a varredura da hora, o layout dos arquivos e o particionamento ficam de fora. Backups, logs e métricas não são verificados. Os preços são os valores didáticos do registro, e a regra é a do enunciado, não aconselhamento jurídico.

## O que experimentar

- Mova o cartão Spark da referência para us-east e rode os dois testes. Aqui ele passa; explique por que não deveria.
- Dê 30 instâncias ao cartão Flink da referência e rode o teste oculto: veja a fila acumulada do stream crescer durante o pico.
- Mova o warehouse para eu-central e rode o teste visível: que tipo de requisição agora quebra as regras?
