# Solução comentada

## Para onde vai a carga

Cada webhook precisa de uma chamada ao modelo e de uma chamada ao serviço Git. A do modelo é a longa: cerca de 1,1 s até o primeiro token, cerca de 0,8 s para ler 4.000 tokens de prompt e cerca de 0,8 s para escrever 80 tokens. Em um dia normal o p95 até concluir fica abaixo de 5 s, bem dentro dos 10 s do serviço Git.

O limite que importa são os tokens, não as requisições. 3 revisões por segundo são 180 por minuto, menos de 10% das 2.000 requisições por minuto. Mas cada revisão gasta cerca de 4.080 tokens, então a conta gasta cerca de 734.000 tokens por minuto: 61% dos 1.200.000 permitidos.

Os dois testes ocultos quebram a suposição de "cerca de 3 s":

- **"O provedor corta seu limite de tokens"**: do segundo 20 ao segundo 80, o limite de tokens da conta cai para 200.000 por minuto, cerca de 0,8 revisão por segundo. Assim que a cota do minuto é gasta, a maioria das chamadas é recusada com um 429.
- **"A API do modelo fica lenta"**: do segundo 20 ao segundo 60, cada chamada ao modelo leva 8 s a mais, então uma revisão leva cerca de 11 s.

## O design de referência

Um AWS ALB envia os webhooks para 2 App Servers Go. Cada um publica o webhook em uma Queue Amazon SQS e responde ao serviço Git na hora: a entrega dá certo em milissegundos, faça o modelo o que fizer. 2 Celery Workers consomem a fila, chamam um cartão Claude API (Tipo de modelo Chat) e publicam a revisão no serviço Git. A fila tem uma Dead-Letter Queue, então uma revisão que continua falhando fica guardada em vez de se perder; o teste a conta do mesmo jeito.

Duas propriedades mudam em relação ao padrão:

- **Máximo de novas tentativas 10 na fila** (padrão 3). Uma mensagem que falhou volta depois de 1, 2, 4, 8, 16 e então 32 segundos. Com 3 novas tentativas, uma mensagem desiste cerca de 7 segundos depois da primeira falha, muito antes de um corte de um minuto acabar. Com 10, ela continua tentando por cerca de três minutos. Com o padrão 3, o mesmo design falha no teste do corte de tokens: suas revisões acabam na Dead-Letter Queue.
- **Concorrência por instância 32 nos Workers** (padrão 8). Durante a lentidão, uma revisão ocupa seu slot por cerca de 12 s, então 3 por segundo precisam de cerca de 36 slots. Os 16 slots padrão terminariam só cerca de 16 ÷ 12 ≈ 1,3 revisão por segundo. Um slot de worker passa a maior parte do tempo esperando o modelo, então os slots extras não mudam o preço dos Workers.

Custa cerca de US$ 82.262 por mês. Os tokens do modelo são US$ 81.946 disso; os App Servers e os Workers custam US$ 140 cada, o ALB US$ 25 e o SQS cerca de US$ 10. Em um dia normal o p95 até concluir é de cerca de 4.580 ms, os Workers ficam cerca de 16% ocupados e não há erros.

Quando o provedor corta o limite, os Workers continuam puxando revisões, e as recusadas voltam para a fila para esperar a vez. As revisões chegam atrasadas, mas chegam todas: um p95 até concluir de cerca de 69 s (abaixo dos 180 s do teste), sem erros, nenhuma perdida e nenhuma na fila de mensagens mortas. Quando o modelo fica lento, os Workers carregam mais revisões ao mesmo tempo (cerca de 27% ocupados ao longo da execução) e o p95 até concluir é de cerca de 12,1 s, sem erros.

Para o desafio de custo, a busca por provas não encontrou nada mais barato que a referência: quase toda a conta são tokens, e todo design gasta os mesmos tokens. Este problema não tem desafio de custo.

## Por que a primeira tentativa quebra

A primeira tentativa é um handler de webhook que faz a revisão inteira antes de responder: o mesmo ALB e 2 App Servers Go, chamando o cartão Claude API e depois o serviço Git. Custa cerca de US$ 82.111 e passa em um dia normal: seu p95 é de cerca de 4.316 ms, abaixo dos 10 s do serviço Git, sem erros.

Quando o provedor corta o limite, cada chamada recusada ao modelo faz o webhook falhar, e ninguém tenta de novo: cerca de 23,7% das pull requests ficam sem revisão. Quando o modelo fica lento, uma revisão leva cerca de 11 s, além dos 10 s do serviço Git, e o serviço Git desiste de cerca de 32,8% das entregas ao longo da execução. O modelo responde mais tarde, mas não sobra ninguém para quem responder.

A lição é esta: um webhook é uma requisição vinda do sistema de outra pessoa, com o timeout e a política de novas tentativas dela. Aceite, guarde e responda na hora; faça o trabalho lento e limitado por taxa a partir de uma fila, com novas tentativas que durem mais que o minuto ruim do provedor.

## O que o simulador deixa de fora

A qualidade da revisão não é avaliada. Serviços Git reais assinam seus webhooks e enviam cada atualização de pull request como um evento separado; aqui cada webhook é uma revisão, não há deduplicação de pushes rápidos seguidos e nenhuma verificação de que um commit mais novo tornou obsoleta uma revisão antiga. A API do serviço Git não tem limite de taxa aqui. As contagens de tokens são sorteadas a partir das médias informadas; diffs reais variam muito mais, e os muito grandes costumam ser divididos ou cortados. A redução de nível de um provedor é modelada como um corte no limite de tokens por um minuto.

## Coisas para testar

- Volte o Máximo de novas tentativas da fila para 3 e execute "O provedor corta seu limite de tokens". Para onde vão as revisões?
- Volte os Workers para 8 slots cada e execute "A API do modelo fica lenta". Quanto tempo a fila acumulada leva para esvaziar?
- Na primeira tentativa, aumente o Timeout do Client para 60.000 ms e execute a lentidão de novo. Depois pergunte se o serviço Git deixaria você fazer isso.
