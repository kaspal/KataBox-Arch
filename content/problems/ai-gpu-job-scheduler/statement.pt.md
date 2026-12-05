# Agendar jobs em um cluster de GPU compartilhado

## O produto

O seu time de plataforma de ML mantém um único cluster de GPU compartilhado pela empresa inteira. Os pesquisadores enviam jobs a ele por uma API interna: avaliações urgentes pelas quais alguém está esperando (um release candidate precisa ser verificado antes de ser publicado) e jobs em massa pelos quais ninguém espera (varreduras de hiperparâmetros, fine-tunes agendados, benchmarks noturnos). GPUs são caras, então a ideia é que o cluster fique ocupado: o trabalho em massa preenche cada GPU de que o trabalho urgente não precisa. O que incomoda os seus usuários é um job urgente preso atrás de uma pilha de jobs em massa.

**Tempo em escala.** Jobs reais rodam por minutos ou horas. O simulador roda dois minutos, então o tempo está reduzido: um job que leva cerca de 2 s em uma GPU aqui representa um de cerca de 15 minutos, e o limite de 8 s representa "pronto em cerca de uma hora depois de enviado".

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Pico de envios | 6 jobs/s (3 urgentes, 3 em massa) |
| Latência p95 (urgente: do envio até a conclusão; em massa: até o envio ser aceito) | 8 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 4.500 por mês |

## O tráfego

- **Enviar um job de avaliação urgente** (50%). A requisição chega aos seus App Servers, que colocam o job em uma Queue. Um Worker o retira da Queue e o roda em uma GPU. O tempo medido vai do envio até o job terminar.
- **Enviar um job em massa (varredura ou fine-tune agendado)** (50%). O mesmo caminho, mas um job em massa roda três vezes mais tempo na sua GPU. Ninguém espera por ele: o tempo medido vai só até o envio ser aceito (a Queue o guarda), então o limite do p95 é decidido, na prática, pelos jobs urgentes (em um dia normal, mais ou menos pelos seus 10% mais lentos). Os jobs em massa são marcados como trabalho em massa, então uma Queue com "Ao vivo antes do volume (prioridade)" ligado entrega primeiro cada job urgente.

Um job urgente roda por cerca de 2 s em uma GPU na mediana, com uma cauda lenta de cerca de 8 s no p99; um job em massa roda cerca de 6 s na mediana. O cluster é formado por nós de GPU de 8 GPUs cada, e uma GPU roda um job de cada vez. Desenhe cada nó de GPU como um cartão Worker com 8 Instâncias (uma por GPU), "Concorrência por instância" 1 e "Tempo de serviço" 2.000 ms; o simulador não impede que você aumente a concorrência, então mantenha-a em 1. Um job fica com a sua GPU até terminar.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia de trabalho normal**: o tráfego acima, no pico, por dois minutos.

Mais dois testes são ocultos, e você só vê os nomes deles: **Dia de lançamento: quatro vezes os jobs urgentes** e **Dia de lançamento, e um nó de GPU falha por 80 s**. O seu design precisa passar nos três.
