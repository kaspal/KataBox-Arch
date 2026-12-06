# Resumos de notificações

## O produto

Você cuida do resumo matinal de um app de chat de equipes. Em vez de um aviso a cada menção, as pessoas podem pedir um e-mail por dia: tudo o que aconteceu enquanto estavam fora, agrupado por canal. As pessoas o leem com o primeiro café, então ele precisa estar na caixa de entrada até as 7:00. Um resumo só pode ser montado depois que a atividade da noite chegou, então o job começa às 6:50. Isso deixa dez minutos para montar e enviar todos os resumos. Um resumo que chega às 7:20 é um que ninguém lê.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Resumos | 30.000 toda manhã |
| Todo resumo enviado | Em até 600 s do início do job |
| Taxa de erros | 0,1% ou menos |
| Resumos perdidos | Nenhum |
| Orçamento | US$ 3.600 por mês |

## O tráfego

Não há tráfego de usuários para atender: o job da manhã é toda a carga.

- **Montar e enviar os resumos desta manhã**. Às 6:50 um Scheduler inicia um job Batch de 30.000 tarefas, uma por resumo. Cada tarefa leva cerca de 0,3 segundo de executor para juntar as notificações de um usuário e renderizá-las, mais o overhead do card Batch para iniciar a tarefa (200 ms por padrão), e ela lê as notificações do usuário de um banco de dados. Depois o resumo é enviado pelo provedor de e-mail. A tarefa pode chamar o provedor sozinha, segurando seu executor até o provedor responder, ou publicar o resumo em uma fila e deixar um Worker enviá-lo.

O provedor de e-mail responde em cerca de 150 ms na mediana, com uma cauda lenta que chega a 1 s no p99. Ele aceita no máximo 200 chamadas por segundo da sua conta; uma chamada acima do limite é recusada.

O job é avaliado pelo momento em que seu último resumo é enviado. O teste roda por 700 s, então um job que ainda está rodando no fim perdeu o prazo.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma manhã comum**: o job acima, com o provedor na velocidade habitual.

Mais um teste é oculto, e você vê só o nome dele: **O provedor de e-mail está lento esta manhã**. Seu design precisa passar nos dois.
