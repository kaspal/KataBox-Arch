# Solução comentada

## Para onde vai a carga

Duas coisas muito diferentes acontecem para cada mensagem. A resposta do modelo leva segundos: cerca de 1,1 s antes do primeiro token, depois cerca de 300 tokens a 100 tokens por segundo, então mais ou menos 4 a 5 s na mediana e cerca de 7 s no p95. A escrita do trace é pequena, mas um data warehouse é lento em escritas pequenas: cada uma ocupa um dos seus 8 slots por cerca de 300 ms.

No pico de 5 mensagens por segundo, os traces precisam de 5 × 0,3 = 1,5 dos 8 slots do data warehouse, cerca de 19%. O lançamento multiplica isso por 4: 20 traces por segundo precisam de 6 slots, 75%. A conta do modelo não é o limite: 20 mensagens por segundo de cerca de 1.100 tokens são 1.320.000 tokens por minuto, abaixo dos 2.000.000 permitidos.

A lentidão é onde o formato importa. Com 8 s a mais, cada escrita leva cerca de 8,3 s, então 8 slots concluem cerca de 8 / 8,3 ≈ 1 trace por segundo enquanto chegam 5. O data warehouse fica para trás em cerca de 4 traces a cada segundo durante 40 segundos. A pergunta é quem espera por essa fila acumulada.

## O design de referência

Um cliente Web com um Timeout de 30.000 ms envia mensagens a um AWS ALB, que as distribui entre 4 App Servers Go. Eles chamam uma Claude API (Limite de requisições por minuto 4.000, Limite de tokens por minuto 2.000.000), respondem o chat e publicam o seu trace em um Stream Apache Kafka com 12 partições. Um Stream Processor Apache Flink com 2 instâncias e uma Concorrência por instância de 8 consome o Stream e grava cada trace em um Data Warehouse Snowflake com as configurações padrão (1 instância, 8 slots). Isso custa cerca de US$ 64.565 por mês, e os tokens são quase tudo: US$ 62.440 da Claude API, US$ 1.387 do Snowflake (cobrado enquanto roda, o que em um dia movimentado é quase sempre), US$ 280 dos App Servers, US$ 280 do Flink, US$ 153 do Kafka e US$ 25 do ALB. Um dia normal tem um p95 de cerca de 6,9 s e nenhum erro.

"Dia de lançamento" multiplica o tráfego por 4 a partir dos 30 segundos, durante 2 minutos, em uma execução de 3 minutos. Um lançamento real dura horas; o teste é longo o bastante para qualquer fila acumulada aparecer. O data warehouse fica cerca de 75% ocupado com traces, 12 partições deixam 12 escritas rodarem ao mesmo tempo, e os App Servers têm folga. Não há erros e o p95 fica em cerca de 7,4 s.

"O data warehouse fica lento" acrescenta 8 s a cada escrita no data warehouse a partir dos 20 segundos, durante 40 segundos, em uma execução de 90 segundos. Os App Servers nem percebem: publicam o trace no Kafka em poucos milissegundos e respondem o chat. As escritas do Flink agora levam cerca de 8,3 s cada, e com no máximo 12 em andamento os traces se acumulam no Stream, mais ou menos 140 deles no fim da lentidão (uma conta aproximada a partir dos números acima). Nenhum se perde: eles ficam no Kafka até o Flink gravá-los, e a fila acumulada se esvazia em segundos quando o data warehouse volta a ser rápido. Os dashboards ficam atrasados por cerca de um minuto, o que eles podem se permitir. O chat tem um p95 de cerca de 7,2 s e nenhum erro.

Não há desafio de custo para este problema. Os tokens são cerca de 97% da conta e o tráfego os define; o design mais barato encontrado que passa em todos os testes custa o mesmo que a referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo cliente Web, ALB, App Servers e Claude API, com os próprios App Servers gravando cada trace no mesmo data warehouse Snowflake, logo depois de o modelo responder. Custa cerca de US$ 64.132, um pouco menos sem Kafka e Flink, e passa em "Um dia normal" com um p95 de cerca de 7,4 s: a escrita de 300 ms é somada a toda resposta, mas há espaço para ela. Passa até em "Dia de lançamento", com um p95 de cerca de 7,7 s, porque o data warehouse ainda dá conta.

A lentidão a quebra: um p95 de cerca de 26,7 s e cerca de 13,8% de erros. Toda mensagem agora espera pela escrita do seu próprio trace, e as escritas ficam na fila atrás dos 8 slots lentos do data warehouse. Em 10 segundos, as respostas levam de 15 a 25 s, embora o modelo esteja tão rápido quanto antes. A partir de cerca de 20 segundos de lentidão, as mensagens começam a atingir o Timeout de 30 s do cliente e falham, até o data warehouse voltar a ser rápido e a sua fila se esvaziar.

Um data warehouse maior não resolve. Com 4 instâncias Snowflake (32 slots), a primeira tentativa custa cerca de US$ 68.293 e ainda falha na lentidão com um p95 de cerca de 17,3 s: 32 slots a 8,3 s concluem cerca de 3,9 traces por segundo, ainda menos do que chegam, e cada resposta ainda espera pelo menos 8,3 s pela sua própria escrita.

A lição é esta: trabalho que o usuário não precisa ver não deveria ficar no caminho do usuário. Um trace é para os analistas, então registre-o com segurança (uma publicação em um Stream) e deixe um consumidor levá-lo ao data warehouse no ritmo do data warehouse. Assim, um data warehouse lento custa dashboards atualizados por um minuto, não chats com falha.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada, e nem o que há em um trace: o seu tamanho, os seus campos ou o valor de custo que ele leva. As próprias consultas dos dashboards não fazem parte do tráfego, então nunca disputam slots do data warehouse com as escritas de traces. Um job Flink real (ou o Snowpipe Streaming) envia os traces ao data warehouse em lotes, o que torna o carregamento de cada trace muito mais barato; aqui todo trace é uma escrita de 300 ms nos dois designs, então o data warehouse custa o mesmo. A entrega exatamente uma vez não é verificada, e a retenção do Kafka (7 dias) nunca é atingida em um teste. O streaming da resposta é modelado só como tempo, e o p95 é medido quando o App Server responde. Os preços por token são os valores do registro.

## O que experimentar

- Defina as Partições do Stream como 2 e execute "Dia de lançamento". Observe a fila acumulada do Stream: 2 escritas em andamento a 300 ms cada movem menos traces do que chegam, enquanto o chat continua rápido.
- Dê 4 instâncias ao Snowflake da primeira tentativa e execute a lentidão. Compare o p95 com o da referência.
- Na referência, derrube o cartão Snowflake por 30 s e veja o Stream guardar os traces até ele voltar.
