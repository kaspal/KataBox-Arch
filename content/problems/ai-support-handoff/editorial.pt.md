# Solução comentada

## Para onde vai a carga

Nove mensagens em dez são chat comum: o App Server chama o modelo e devolve a resposta, em cerca de 2 a 3 segundos. O modelo é a conta: cerca de 10 chamadas por segundo de cerca de 660 tokens.

A décima mensagem é a passagem. Ela tem duas partes com donos muito diferentes. O resumo vem do seu modelo, e o cliente vê o resultado dele. O ticket vai para o sistema de outra pessoa, o helpdesk, e o cliente não precisa ver nada dele além de que vai existir. Esse é o problema todo: se a resposta ao cliente espera o helpdesk, cada soluço do helpdesk vira uma falha no seu chat.

Os testes ocultos são esses soluços. "A API do helpdesk leva 20 s por chamada durante um minuto" soma 20 s a cada chamada ao helpdesk do segundo 20 ao segundo 80 de um teste de 150 s. "O helpdesk cai por 45 s" faz toda chamada falhar do segundo 20 ao 65. Nenhum dos dois mexe no modelo.

## O design de referência

O cliente web envia as mensagens para App Servers Go (2 instâncias), que chamam um cartão Model Inference Claude API com os padrões. Para uma passagem, o App Server escreve o resumo com o modelo, publica o ticket em uma Queue Amazon SQS com Máximo de novas tentativas 10 e responde ao cliente. Um Celery Worker com os padrões (2 instâncias, 8 tarefas simultâneas cada) consome a Queue e chama o helpdesk, desenhado como um cartão Third-Party API com Provedor "helpdesk".

Custa cerca de US$ 53.624 por mês: US$ 53.341 pelos tokens do modelo, US$ 140 pelos App Servers, US$ 140 pelos Workers e US$ 3 pela Queue. Em um dia normal o p95 é de cerca de 2,6 s, definido pelo modelo, sem erros e sem tickets perdidos.

Quando o helpdesk fica em 20 s por chamada, o cliente não percebe: a resposta foi enviada quando o ticket chegou à Queue. Os Workers percebem. Uma passagem chega cerca de uma vez por segundo e agora ocupa um slot de Worker por 20 s, então durante aquele minuto as passagens precisam de cerca de 20 slots e os Workers têm 16: eles ficam cheios, e os tickets esperam na Queue. Ao longo do teste todo os Workers ficam cerca de 39% ocupados em vez de 3%. Os tickets abrem atrasados, mas todos abrem. O teste termina com um p95 de cerca de 2,7 s, 0,07% de erros (uma resposta de chat de vez em quando passa dos 5 s do cliente, como em qualquer dia) e nenhum ticket perdido.

Quando o helpdesk está fora do ar, toda chamada do Worker falha e a Queue entrega o ticket de novo mais tarde, com backoff entre as tentativas. **Máximo de novas tentativas 10** é a única propriedade alterada em relação ao padrão, e a queda é que a decide. Com o padrão 3, um ticket que chega no começo da queda de 45 s gasta suas tentativas antes de o helpdesk voltar: 27 tickets se perdem. Com 5, perdem-se 10; com 6, nenhum. 10 deixa folga para uma queda um pouco mais longa que esta. O teste termina sem erros e sem tickets perdidos.

O desafio de custo não encontrou nenhum design a 80% deste custo ou menos: os tokens do modelo são mais de 99% da conta.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum faz o App Server chamar o helpdesk ele mesmo, logo depois do resumo, e responder ao cliente quando o número do ticket volta. Custa cerca de US$ 53.481 e passa em "Um dia normal": o helpdesk responde em cerca de 250 ms, então a passagem é só um pouco mais lenta que uma mensagem de chat.

Quando o helpdesk fica em 20 s, toda passagem naquele minuto o espera, e o cliente desiste depois de 5 s. Cerca de uma requisição por segundo falha durante um minuto, e o teste termina com cerca de 2,9% de erros, acima do limite de 1%. Pior que o número: o cliente viu um erro depois de pedir uma pessoa, e o trabalho do App Server foi desperdiçado.

Quando o helpdesk está fora do ar, toda passagem naqueles 45 s falha na hora: cerca de 3,1% de erros. Nada tenta de novo, porque a requisição que tentaria de novo é a mensagem de chat de um cliente que já falhou.

A lição é esta: quando uma etapa chama um sistema que você não opera e o usuário não precisa da resposta dele, não faça o usuário esperar por ela. Coloque-a em uma fila, responda na hora e deixe um worker fazer a chamada com novas tentativas dimensionadas para as quedas que esse sistema realmente tem.

## Trade-offs

- **O cliente não recebe número de ticket.** Com a Queue, a resposta só pode prometer que uma pessoa vai responder. Se os clientes precisam do número, gere sua própria referência antes de publicar e anexe-a ao ticket do helpdesk quando ele for criado.
- **Workers contra uma API lenta.** Mais Workers não deixam um helpdesk lento mais rápido; só deixam mais chamadas esperando ao mesmo tempo. Aqui os 16 slots ficam um pouco para trás durante o minuto lento e se recuperam depois, o que é aceitável para um ticket que pode levar minutos. Se as passagens crescessem, as 15 chamadas por segundo que o helpdesk aceita virariam o limite, e uma Queue também é o que permite ficar abaixo dele.
- **Uma Dead-Letter Queue** guardaria os tickets que esgotam as novas tentativas em vez de perdê-los. O teste não precisa de uma com 10 novas tentativas, e ele limita os tickets na fila de mensagens mortas a zero de qualquer forma: um ticket em uma DLQ ainda é um cliente a quem ninguém retornou.

## O que o simulador deixa de fora

O simulador não verifica se um ticket é aberto só uma vez. Um Worker real que estoura o tempo depois de o helpdesk criar o ticket o criaria de novo na nova tentativa; envie uma chave de idempotência (sua própria referência) em toda chamada de criação. A qualidade do resumo, a fila dos próprios agentes e o e-mail ao cliente não são simulados. A lentidão e a queda do helpdesk são declaradas pelos testes; um helpdesk real também pode devolver erros em algumas chamadas e não em outras. Os preços são os preços didáticos do registro para um modelo hospedado da classe Sonnet; a assinatura do próprio helpdesk não é cobrada.

## Coisas para testar

- Remova a Queue e ligue o App Server direto ao helpdesk, depois execute o teste do helpdesk lento. Observe quais requisições falham.
- Volte o Máximo de novas tentativas da Queue para 3 e execute o teste da queda. Conte os tickets perdidos.
- Dê aos Workers 1 instância com Concorrência por instância 4 e execute o teste do helpdesk lento. Veja quanto tempo os tickets levam para abrir agora.
