# Solução comentada

## Para onde vai a carga

O tempo aqui é reduzido: um segundo simulado representa um minuto real, então um build de cerca de 5 s é um build real de cerca de 5 minutos, e o limite de 30 s é o prazo de 30 minutos.

Conte slots de runner. Um build ocupa um por cerca de 6 s em média (a mediana é 5 s, e a cauda lenta puxa a média para cima). Em uma tarde normal chegam 5 builds por segundo, então cerca de 30 builds estão rodando a cada momento: 8 runners de 4 slots ficariam cheios, 12 ficam confortáveis.

Às 10 da manhã chegam cinco vezes mais builds, por duas horas (120 s). São cerca de 150 builds rodando ao mesmo tempo, o equivalente a 38 runners. Metade deles são builds da branch principal: cerca de 75 slots, 19 runners, só para os builds pelos quais alguém espera para fazer deploy. Os outros 75 slots são pull requests que não bloqueiam ninguém.

Então a manhã faz duas perguntas. Como o pool vai de 12 runners para cerca de 20 e volta, sem pagar por 20 o dia todo? E quando nem 20 runners conseguem compilar tudo de uma vez, quais builds esperam?

## O design de referência

Os webhooks do host Git chegam a uma API de CI de 2 Go App Servers, que publicam cada build em uma Queue RabbitMQ com "Ao vivo antes do volume (prioridade)" ligado. Os runners são um único cartão Celery Worker, Build runners: 12 instâncias para começar, "Concorrência por instância" 4 como o enunciado pede, e um tempo de serviço de 5.000 ms, a duração de um build. Eles ficam em um AWS Auto Scaling group com mínimo de 8, máximo de 20, a meta padrão de 60% ocupado e um atraso para escalar de 5 s, os 5 minutos que um novo runner leva para iniciar.

Em "Uma tarde normal" o grupo se estabiliza em torno de 15 runners, cerca de 50% ocupados, e o design custa cerca de US$ 1.272 por mês: US$ 1.062 pelos runners em média, US$ 140 pela API de CI e US$ 70 pelo RabbitMQ. O p95 fica em cerca de 10,7 s, que é só a cauda lenta dos próprios builds: nada espera.

Às 10 da manhã o grupo vê seus runners ocupados e adiciona mais, até 20, e depois os devolve quando a manhã acaba. Na média do teste de dez horas, os runners custam US$ 1.307, e o design cerca de US$ 1.517, 84% do orçamento. Os runners ficam cerca de 69% ocupados. O p95 fica em cerca de 10,9 s: os builds da branch principal ficam apenas um pouco mais lentos do que à tarde.

Isso é a prioridade funcionando. 20 runners têm 80 slots, e os builds da branch principal precisam de cerca de 75 deles durante a manhã. Todo build da branch principal passa na frente de toda pull request na fila, então só espera pelo próximo slot livre. As pull requests ficam com o que sobra, e são elas que esperam: se você medir também até o fim delas, o p95 naquela manhã passa de um minuto, mais de uma hora em tempo real. Esse é o compromisso que este orçamento faz, e o enunciado permite. O build que bloqueia um release vai primeiro; o build que só um desenvolvedor está curioso para ver vai quando houver espaço.

O mínimo de 8 deixa o pool encolher abaixo dos 12 com que começa quando os builds estão calmos, e o máximo de 20 é o que mantém a manhã dentro do orçamento. Com máximo de 14, só os builds da branch principal já não cabem, e o p95 naquela manhã fica em cerca de 35,2 s.

Não há desafio de custo para este problema: a busca não encontrou nenhum design aprovado abaixo de 80% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma API e a mesma fila com um pool fixo dimensionado para a tarde: 12 runners, sem escalonamento automático, e uma fila simples, primeiro a entrar, primeiro a sair. Custa cerca de US$ 1.050 e passa em "Uma tarde normal" com o mesmo p95 de cerca de 10,7 s, seus runners cerca de 60% ocupados.

Às 10 da manhã seus 48 slots enfrentam o trabalho de cerca de 150 builds. A fila cresce pelas duas horas inteiras, e cada novo build da branch principal entra no fim dela, atrás de todas as pull requests que já estão esperando. Os runners ficam cerca de 96% ocupados ao longo do teste, e o p95 fica em cerca de 240 s: os builds da branch principal terminam cerca de quatro horas depois do merge, oito vezes o prazo. Nada se perde nem falha. Os builds só atrasam, e ninguém consegue fazer deploy até eles terminarem.

Cada metade da correção sozinha não basta:
- Prioridade com os 12 runners fixos ainda falha, com um p95 de cerca de 57,8 s: só os builds da branch principal já precisam de mais slots do que 12 runners têm.
- O Auto Scaling group da referência sem prioridade também falha, com um p95 de mais de um minuto: 20 runners não conseguem compilar também todas as pull requests, e os builds da branch principal esperam atrás delas. Sem prioridade, o grupo precisa de um máximo de cerca de 32 runners para passar, e a manhã então custa cerca de US$ 1.841, acima do orçamento.

Um pool fixo de 16 runners com prioridade passa, com um p95 de cerca de 19,4 s de manhã e US$ 1.330 por mês. Mas ele paga por 16 runners a cada hora, inclusive as calmas; o Auto Scaling group paga pelo que cada hora precisa, e em um dia real, com noites e fins de semana, a maioria das horas é calma.

## O que o simulador deixa de fora

O tempo está em escala, e as verificações do Auto Scaling group também: elas acontecem a cada 5 segundos simulados, o que representa a cada 5 minutos. Sistemas de CI reais também colocam em cache dependências e saídas de build para que um build pule trabalho que já fez antes, cancelam o build de uma pull request quando um push mais novo o substitui, e dividem uma suíte de testes lenta entre vários runners; tudo isso encolhe a manhã. As máquinas runner aqui cobram um preço fixo por instância-mês, na média do teste; as reais cobram por minuto, o que torna um pool que encolhe à noite ainda mais barato.

## Coisas para testar

- Desligue "Ao vivo antes do volume (prioridade)" na referência e rode o teste oculto. Depois aumente o máximo até passar, e compare o custo com o orçamento.
- Reduza o máximo para 14 e veja os builds da branch principal começarem a esperar.
- Substitua o Auto Scaling group por um pool fixo, e encontre o menor pool que passa com a prioridade ligada e com ela desligada.
