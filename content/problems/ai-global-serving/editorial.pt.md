# Solução comentada

## Para onde vai a carga

Três coisas decidem este design: onde o histórico é escrito, quais GPUs respondem às mensagens da UE e quantas GPUs sobram quando algo é perdido.

Primeiro o histórico. Cada mensagem faz duas escritas, a mensagem do usuário e a resposta. No pico, isso dá 30 × 2 = 60 escritas por segundo, e 24 delas pertencem a usuários da UE. O card DNS distribui os usuários entre as regiões sem levar em conta onde eles moram, então uma mensagem da UE é servida em todas as regiões para as quais o card DNS aponta. A única forma de manter o histórico da UE na UE é cada App Server, onde quer que rode, escrever em um banco de dados em uma região `eu`. O histórico dos usuários dos EUA não tem regra, então um banco de dados da UE pode guardar o de todo mundo.

Um banco de dados tem um primário e réplicas, e a regra acompanha o trabalho do primário. Quando o primário é perdido, uma réplica é promovida, e a partir daí toda escrita cai nela. Então a região da réplica importa tanto quanto a do primário: ela também precisa ter a tag `eu`, e precisa ser uma região diferente da do primário, senão uma região perdida leva as duas.

Depois as chamadas ao modelo. O processamento conta para a residência tanto quanto o armazenamento: a GPU que lê uma mensagem da UE e escreve a resposta precisa estar em uma região `eu`. Nada roteia uma mensagem pela residência do usuário. O card DNS manda usuários da UE para todas as regiões saudáveis atrás dele, e um App Server alterna entre todos os cards Model Inference aos quais está ligado. Então a regra alcança toda GPU que qualquer App Server pode chamar, e toda região para onde o card DNS pode mandar usuários, hoje ou depois de um failover. Um pool de GPUs em us-east responderia a cerca de metade das mensagens da UE em um dia normal se os App Servers estivessem ligados a ele, e a todas se fosse um standby que assume quando a UE fica fora do ar. O único lugar seguro para as GPUs são as regiões da UE, e os usuários dos EUA também são respondidos lá.

Depois a contagem de GPUs. Antes do primeiro token, uma mensagem precisa de 200 ms mais o prompt a 5.000 tokens por segundo: 0,2 + 800 / 5.000 = 0,36 s para um prompt típico, 0,6 s para um longo, mais cerca de 70 ms em cada sentido quando o App Server chama a GPU na outra região. O limite é 1 s. A resposta é então escrita a 80 tokens por segundo sozinha e a 40 com um lote cheio de 64, então uma GPU escreve no máximo 64 × 40 = 2.560 tokens por segundo. O pico pede 30 × 250 = 7.500 tokens por segundo, e mais na prática, já que as respostas longas puxam a média acima dos 250 típicos. Três GPUs a 100% não chegam a bastar; quatro ficam cerca de três quartos cheias.

Em um dia normal, dois pools dividem esse trabalho. Em um dia ruim, um pool o faz sozinho, quando qualquer uma das regiões da UE fica fora do ar. Então cada pool precisa levar o pico inteiro sozinho.

## O design de referência

Um cliente Web com Timeout de 30.000 ms, 2 Novas tentativas, Backoff entre tentativas de 200 ms e o Jitter do backoff em Completo (espera aleatória) chama um card DNS Route 53 (TTL 30 s, Round robin). Ele aponta para duas regiões, ambas com a Tag de residência `eu`:

- **eu-west**: um AWS ALB, 4 App Servers Go, um card vLLM on GPU com 4 Instâncias e Slots de lote por GPU em 64, e o primário PostgreSQL do histórico.
- **eu-central**: o mesmo, com uma réplica PostgreSQL no lugar do primário, ligada a partir do primário com uma conexão Replicar.

Os dois bancos de dados têm Tempo de failover de 10 s. As duas camadas de App Servers escrevem no primário com conexões Consulta, e cada camada está ligada aos dois cards vLLM. Não há região nos EUA: uma GPU lá poderia responder a uma mensagem da UE e quebrar a regra, então os usuários dos EUA também são respondidos a partir da Europa.

Custa cerca de US$ 7.002 por mês: US$ 5.872 pelas 8 GPUs, US$ 520 pelos dois bancos de dados, US$ 560 pelos 8 App Servers e US$ 50 pelos dois ALBs.

Em um dia normal, cada pool de GPUs fica cerca de 24% ocupado, o tempo até o primeiro token (TTFT) p95 é de cerca de 0,79 s, o p95 da resposta inteira é de cerca de 9,7 s, e não há erros nem violações de residência.

"A região do banco de dados do histórico fica fora do ar" perde eu-west aos 30 segundos de uma execução de 5 minutos, de vez: o ALB, os App Servers, as GPUs e o primário. Por alguns segundos o card DNS ainda manda metade dos usuários para lá, até dois health checks seguidos a acharem fora do ar, e toda escrita espera a réplica assumir 10 s depois. Esses segundos dão cerca de 4,6% de erros, a maioria tentada de novo pelo cliente. Depois disso a réplica de eu-central é o primário, e as GPUs de eu-central levam todas as 30 mensagens por segundo, ambos ainda na UE: o TTFT p95 fica em cerca de 0,65 s (nenhuma chamada atravessa mais uma região), o p95 da resposta inteira em cerca de 11,8 s, e não há violações de residência.

"Um dia de auditoria só com a UE: o primário do banco de dados falha, e depois a região para onde ele passou" manda toda mensagem de um usuário da UE com a mesma taxa total, então cada uma das 60 escritas e 30 chamadas ao modelo por segundo precisa ficar na UE. A execução dura 7,5 minutos. O primário é parado aos 30 segundos, por 40 segundos, e a réplica em eu-central assume; o antigo primário volta como réplica. Depois, a partir dos 100 segundos, a região que agora tem o primário, eu-central, fica fora do ar por 60 segundos: o ALB, os App Servers, as GPUs e o novo primário. O banco de dados volta para eu-west, e as GPUs de eu-west levam todas as mensagens sozinhas. Cerca de 6,2% das mensagens falham em torno das duas falhas, o TTFT p95 fica em cerca de 0,74 s, o p95 da resposta inteira em cerca de 9,5 s, e não há violações de residência.

Não há desafio de custo para este problema: uma busca por um design mais barato que passe em todos os testes não encontrou nenhum abaixo de 80% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum acerta o banco de dados e mantém as GPUs fora dos EUA em um dia normal. Ela roda tudo em eu-west: um ALB, 4 App Servers Go, um card vLLM com 4 GPUs e o primário PostgreSQL, com a réplica em eu-central. Para recuperação de desastres, ela mantém um standby em us-east, ao lado dos servidores da empresa nos EUA: um ALB, 4 App Servers e um card vLLM com 4 GPUs, ligados só entre si e ao primário da UE. O Roteamento do card DNS está em Failover (primeiro saudável), com eu-west primeiro, então us-east não recebe tráfego enquanto eu-west está no ar. Ela custa os mesmos US$ 7.002 por mês e passa em "Um dia normal": toda mensagem é servida em eu-west, as GPUs de lá ficam cerca de 58% ocupadas, o TTFT p95 fica em cerca de 0,65 s e o p95 da resposta inteira em cerca de 11,6 s.

Quando eu-west fica fora do ar, o card DNS manda todo mundo para us-east. O histórico está bem: a réplica em eu-central é promovida, e toda escrita continua caindo na UE. Mas toda mensagem da UE agora é respondida pelas GPUs de us-east. Os erros ficam perto dos da referência (cerca de 5,8%), a latência está boa, e o teste falha mesmo assim: cerca de 3.100 violações de residência, uma para cada mensagem da UE desde o momento em que o card DNS troca até o fim da execução. O teste de auditoria passa, porque nele eu-west nunca fica fora do ar. A recuperação de desastres levou o processamento para o lugar aonde ele nunca deve ir.

Outras primeiras tentativas quebram de formas instrutivas:

- **Um pool de GPUs em cada continente.** Regiões us-east e eu-west, cada uma com App Servers e 4 GPUs, todo App Server ligado aos dois pools, e o banco de dados em eu-west e eu-central: o design que serve para uma regra só sobre histórico armazenado. Ele falha em "Um dia normal" de cara: os App Servers alternam entre os pools, então cerca de metade das mensagens da UE é respondida em us-east, cerca de 340 violações no teste de um minuto. Quando eu-west fica fora do ar, todas são: cerca de 3.300.
- **A réplica em us-east.** A referência com a réplica movida para uma região us-east falha nos dois testes ocultos: depois que a réplica é promovida, as duas escritas de cada mensagem da UE caem em uma região com a tag `us`. São cerca de 6.200 violações quando eu-west fica fora do ar, e cerca de 3.300 no teste de auditoria.
- **Tudo em us-east.** Uma região dos EUA com as GPUs e o banco de dados falha em "Um dia normal" de cara: toda escrita da UE e toda chamada ao modelo da UE é uma violação.
- **Sem réplica.** Um único PostgreSQL em eu-west (US$ 6.742) passa no dia normal e perde todas as escritas quando cai: cerca de 91% de erros quando eu-west fica fora do ar, cerca de 24% no teste de auditoria.
- **Pools dimensionados para metade do pico.** Dois cards vLLM de 3 GPUs cada (US$ 5.534) passam no dia normal. Quando eu-west fica fora do ar, 3 GPUs recebem o pico inteiro, mais tokens por segundo do que conseguem escrever: os lotes enchem, as mensagens ficam na fila, e o teste termina com cerca de 41% de erros e um p95 de cerca de 28 s. O teste de auditoria falha no tempo até o primeiro token (um TTFT p95 de cerca de 3 s) enquanto eu-central está fora do ar.
- **Um card de GPU grande.** As 8 GPUs em um único card vLLM em eu-west custam o mesmo e passam no teste de auditoria, já que eu-west continua rodando nele. Quando eu-west fica fora do ar, não sobra nada para responder: cerca de 91% de erros.

A lição é esta: uma regra de residência é uma regra sobre todos os lugares onde os dados podem acabar, e isso inclui as GPUs que os processam, não só os bancos de dados que os guardam. O failover é um desses lugares: coloque a réplica, a região de standby e qualquer outra coisa que possa assumir um trabalho em uma região com a mesma tag. E uma região que você pode perder é capacidade que você pode perder: cada pool de GPUs precisa levar o pico inteiro sozinho.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada: uma GPU em qualquer uma das regiões dá a mesma resposta. Os usuários não têm localização: um card DNS os distribui entre as regiões por turnos, sem roteamento por geografia, e um App Server não consegue escolher uma GPU pela residência do usuário. Então o simulador não consegue mandar de propósito usuários da UE para GPUs da UE e usuários dos EUA para GPUs dos EUA, e os usuários dos EUA não recebem respostas mais lentas da Europa aqui. Um serviço real acrescentaria roteamento geográfico e um pool de GPUs nos EUA que só os usuários dos EUA alcançam. A residência é verificada quando um banco de dados, cache ou fila armazena ou serve uma requisição e quando um card Model Inference responde a uma; copiar dados por replicação não conta, então uma réplica fora da UE não quebra nenhuma regra no simulador até ser promovida, enquanto na realidade ela guarda cópias do histórico da UE desde a primeira linha que copia. Logs, backups e métricas não são verificados quanto à residência. Regras de residência reais vêm de contratos e de leis como o GDPR; a regra deste problema é a do enunciado, não um parecer jurídico.

A memória das GPUs não é simulada: o limite de 64 respostas ao mesmo tempo em uma GPU vem do enunciado. O failover de 10 s é definido no enunciado; o tempo de failover de um banco de dados real depende da configuração dele. Uma região é perdida de uma vez; quedas reais costumam ser parciais, e podem durar horas onde os testes duram minutos. Iniciar servidores de GPU e carregar o modelo não são simulados, e um card Model Inference não pode ter escalonamento automático aqui. O preço da GPU é o valor didático do registro (um nó de GPU a US$ 734 por mês), não uma cotação.

## Coisas para experimentar

- Mova o standby da primeira tentativa de us-east para eu-central (Tag de residência `eu`) e execute "A região do banco de dados do histórico fica fora do ar" de novo.
- Acrescente uma região us-east com um card vLLM, ligue os App Servers da referência a ele e execute "Um dia normal". Conte as violações.
- Dê 3 Instâncias a cada card vLLM da referência e execute "A região do banco de dados do histórico fica fora do ar". Observe os lotes encherem.
