# Fazenda de builds de CI

## O produto

Você cuida da fazenda de builds de uma empresa com algumas centenas de engenheiros. Cada push em uma pull request inicia um build, e cada merge na branch principal inicia outro. Cada build compila o código e roda os testes em uma máquina runner, e um runner trabalha em um build até ele terminar.

Os dois tipos de build importam de forma diferente. Um build da branch principal é o que vai para produção: até ele terminar, ninguém consegue fazer deploy, e uma main quebrada precisa ser descoberta rápido. Ele precisa terminar em até 30 minutos depois do merge. Um build de pull request só diz a um desenvolvedor se a mudança dele está verde; ele gostaria de saber logo, mas nada espera por isso.

A carga não é constante. À tarde, os builds chegam em ritmo regular. Às 10 da manhã todo mundo já tomou seu café e faz push do trabalho da noite anterior, e por cerca de duas horas chegam cinco vezes mais builds.

**Tempo em escala.** Builds reais levam minutos, e o simulador roda por minutos, então o tempo é reduzido: **um segundo simulado representa um minuto real**. Um build de cerca de 5 s aqui é um build real de cerca de 5 minutos, o limite de 30 s é o prazo de 30 minutos, e um teste de 600 s é um dia de trabalho de dez horas.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico (uma tarde normal) | 5 builds/s (2,5 main, 2,5 pull request) |
| Latência p95 (main: do merge ao build pronto; pull request: até o build entrar na fila) | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 1.800 por mês |
| Builds perdidos | Nenhum |

## O tráfego

- **Compilar um merge na main** (50%). Seu host Git envia um webhook para a sua API de CI, que coloca o build em um broker. Um runner o pega e o compila. O tempo medido vai do merge até o build terminar.
- **Compilar uma pull request** (50%). O mesmo caminho. Ninguém espera por ele: o tempo medido vai só até o build entrar na fila, então na prática o limite do p95 é decidido pelos builds da branch principal. Os builds de pull request são marcados como trabalho em volume, então uma Queue com "Ao vivo antes do volume (prioridade)" ligado entrega primeiro todos os builds da branch principal.

Um build roda por cerca de 5 s na mediana, com uma cauda lenta de cerca de 20 s no p99, e mantém seu slot de runner o tempo todo. Desenhe os runners como um cartão Worker com "Concorrência por instância" 4 (uma máquina runner roda quatro builds ao mesmo tempo) e "Tempo de serviço" 5.000 ms; o simulador não impede você de aumentar a concorrência, então mantenha em 4. Uma nova máquina runner leva cerca de 5 minutos para iniciar e se registrar, então, se você escalar os runners automaticamente, dê ao grupo de Autoscaling um atraso para escalar de pelo menos 5 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma tarde normal**: o tráfego acima, por duas horas (120 s).

Mais um teste é oculto, e você vê apenas o nome: **10 da manhã: todo mundo faz push**. Seu design precisa passar nos dois.
