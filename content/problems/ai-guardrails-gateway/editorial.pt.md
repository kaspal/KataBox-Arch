# Solução comentada

## Para onde vai a carga

No pico, 960 requisições por segundo abrem uma conversa: o App Server lê o DynamoDB e responde em poucos milissegundos. 40 por segundo enviam uma mensagem: o App Server chama o classificador (cerca de 5 ms para começar, 400 tokens lidos a 5.000 por segundo e um rótulo, cerca de 0,1 s), depois a Claude API (1,1 s até o primeiro token, depois 50 tokens a 100 por segundo, cerca de 1,7 s; uma resposta longa de 100 tokens leva cerca de 2,3 s). O App Server ocupa um slot durante tudo isso.

Então as mensagens, 4% do tráfego, ocupam a maioria dos slots: 40 × 1,8 s dá cerca de 72 slots em uso, contra 128 em 2 App Servers Go (64 cada). As conversas precisam de cerca de 10.

O teste oculto, "O classificador de segurança fica lentíssimo", soma 4.000 ms a cada verificação no cartão Triton de 30 s a 70 s de uma execução de 120 s. Uma mensagem agora espera cerca de 4,1 s pela verificação e depois 1,7 s pelo modelo, mais que os 5 s do cliente. Toda mensagem nesses 40 s falha, faça o design o que fizer: a regra diz que uma mensagem não verificada é recusada. Isso é cerca de 1,3% da execução, e o teste permite 3%. A questão é o que mais falha junto com elas.

## O design de referência

Kong como gateway de API, 2 App Servers Go, um cartão Model Inference NVIDIA Triton com Tipo de modelo Classificador (suas 2 instâncias padrão), um cartão Claude API e uma tabela de conversas no DynamoDB, todos com os padrões. Duas propriedades mudam no App Server:

- **Timeout da chamada 3.000 ms.** O App Server desiste de qualquer chamada que demore mais. O timeout é por App Server, não por dependência, então precisa ficar acima da chamada saudável mais lenta: uma resposta longa do modelo leva cerca de 2,3 s. Com 2.500 ms o design ainda passa, mas corta as respostas saudáveis mais longas (cerca de 0,04% de erros em um dia normal em vez de 0,003%).
- **Circuit breaker com erros em 50%.** Quando pelo menos 20 chamadas ao classificador nos últimos 10 s falharam nessa proporção, o breaker abre por 30 s (o padrão de "Breaker aberto por") e toda verificação falha na hora, sem chamada. A mensagem é recusada em poucos milissegundos, como a regra quer, e o slot fica livre de novo.

Custa cerca de US$ 157.585 por mês: cerca de US$ 152.911 pelos tokens do modelo, US$ 2.750 pelo Kong (principalmente por requisição), US$ 1.468 pelas duas GPUs do Triton, US$ 316 pelo DynamoDB e US$ 140 pelos App Servers. Um dia normal tem p95 de cerca de 32 ms (as conversas são 96% do tráfego) e quase nenhum erro.

No teste oculto, as primeiras verificações ficam penduradas por 3 s e falham; cerca de um segundo depois, o breaker já viu falhas suficientes e abre. Daí em diante as mensagens são recusadas na hora, e as conversas nunca esperam. O breaker fecha depois de 30 s enquanto o classificador ainda está lento, dispara de novo depois de mais 3 s e fica aberto até depois do fim da lentidão. O teste termina com cerca de 1,35% de erros, todos de mensagens, e um p95 de cerca de 96 ms.

Para o desafio de custo não há meta: a busca não encontrou nada abaixo de 80% do custo da referência (o melhor foi 99%). Os tokens são quase toda a conta, e o classificador é obrigatório.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem timeout de chamada nem breaker. Custa o mesmo e passa em "Um dia normal" com o mesmo p95 de cerca de 32 ms.

Quando o classificador fica lento, cada mensagem ocupa seu slot até o cliente desistir aos 5 s, não 1,8 s: 40 mensagens por segundo × 5 s dá cerca de 200 slots, e há 128. Os slots se enchem de mensagens que já estão perdidas, e as conversas ficam na fila atrás delas e depois são descartadas. O teste termina com cerca de 7,8% de erros e um p95 de cerca de 1.735 ms. Um guardrail lento derrubou a parte do produto que nunca o chama.

Cada metade da correção sozinha não basta. Só com o timeout de 3.000 ms, cada mensagem ainda ocupa seu slot por 3 s, cerca de 120 slots, e as conversas ainda esperam: um p95 de cerca de 1.191 ms. Só com o breaker, uma chamada nunca falha antes de o cliente desistir, então o breaker aprende tarde demais: cerca de 3,3% de erros. Mais App Servers escondem o problema, a um preço que cresce com o tráfego: 3 ainda falham (um p95 de cerca de 939 ms); 4, o dobro de slots, passam neste teste, porque 256 slots comportam 40 mensagens por segundo por 5 s cada. Um timeout e um breaker não custam nada e não dependem de quão movimentada está a hora.

A lição é esta: uma verificação que precisa falhar fechada também precisa falhar rápido. Recusar a requisição é a resposta segura; esperar uma dependência que não responde só espalha a queda para tudo o que compartilha os servidores dela.

## O que o simulador deixa de fora

A precisão do classificador não é simulada: nada aqui mede mensagens inseguras que passaram ou dados pessoais que escaparam, e o mascaramento em si é gratuito. O circuit breaker não tem sondagens em meia abertura: depois do tempo aberto ele fecha e conta do zero, então um classificador ainda lento o dispara de novo em poucas chamadas. Um timeout de chamada se aplica a toda chamada que um App Server faz; clientes reais podem definir um por dependência. As chamadas das quais o App Server desistiu ainda rodam no classificador, sem ninguém querer. A resposta do modelo é contada até o último token; streaming não é simulado. Os preços são os preços didáticos do registro.

## Coisas para testar

- Remova o breaker da referência e execute o teste oculto. Depois coloque-o de volta e remova o timeout no lugar.
- Defina o Timeout da chamada da referência em 1.000 ms e execute "Um dia normal". Quais chamadas ele corta?
- Dê 4 App Servers à primeira tentativa e execute o teste oculto. Depois calcule os slots de que ela precisaria se as mensagens fossem 8% do tráfego.
