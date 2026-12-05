# Solução comentada

## Para onde vai a carga

Um texto curto tem cerca de 150 + 30 = 180 tokens; uma descrição cerca de 1.500 + 1.500 = 3.000. No pico de 20 requisições por segundo, 19,4 são textos e 0,6 são descrições. Mandado direto ao modelo, isso dá cerca de 3.500 tokens por segundo para os textos e 1.800 para as descrições: cerca de 318.000 tokens por minuto, 71% dos 450.000 que sua conta permite. Um dia normal cabe. Uma liquidação com quatro vezes o tráfego dá cerca de 1,27 milhão de tokens por minuto, perto de três vezes o limite, e uma importação de catálogo com oito vezes as descrições soma cerca de 860.000 tokens por minuto só de descrições.

Os dois tipos de trabalho precisam de duas soluções diferentes. Os textos se repetem palavra por palavra: o mesmo título é mostrado a milhares de compradores no mesmo idioma, e sua tradução nunca muda. Um cache na frente do modelo responde uma repetição sem chamada. As descrições não se repetem, mas ninguém espera por elas, e a API de lote não tem limite por minuto nenhum.

## O design de referência

O Web client envia as requisições para um card App Server Go (2 instâncias). Para um texto, o App Server lê um Cache Redis com 2 GB de memória e um TTL de 86.400 s (um dia), e em uma falha de cache chama um card Claude API em Tempo real e coloca a resposta no cache. 500.000 traduções de 1 KB cabem em 2 GB. Para uma descrição, o App Server publica em uma Queue Amazon SQS; Celery Workers (2 instâncias, Concorrência por instância 64) a pegam e chamam um segundo card Claude API com "Modo da API" definido como "Lote (mais barato, mais lento)".

Custa cerca de US$ 26.934 por mês: cerca de US$ 19.866 pelos tokens do card em lote, US$ 6.761 pelos do card em tempo real, US$ 140 pelos App Servers, US$ 140 pelos Workers, US$ 24 pelo Redis e US$ 2 pela Queue. Comparar a conta do card em tempo real com a de um design que manda todo texto ao modelo (US$ 31.945 de tokens de texto) dá a parcela que o cache responde: cerca de quatro textos em cinco. Em um dia normal o p95 é de cerca de 1.736 ms, definido pelos textos que dão falha de cache, sem erros.

Na liquidação chegam cerca de quatro vezes mais textos, e ainda só cerca de um em cinco chega ao modelo: mais ou menos 175.000 tokens por minuto, 39% do limite. O p95 é de cerca de 1.635 ms, sem erros. Na importação, 4,8 descrições por segundo vão para o card em lote, que não tem limite por minuto. Cada uma leva cerca de 17 s, então cerca de 80 ficam em andamento ao mesmo tempo, e os Workers ficam cerca de 63% ocupados. O p95 é de cerca de 21,5 s (aqui as descrições são um quinto das requisições, então elas o definem), sem erros e nada perdido.

Por que cada prop mudou:
- **TTL 86.400 s.** Uma tradução não fica desatualizada, então não há motivo para jogá-la fora depois dos 300 s padrão. Com o TTL padrão, um texto precisa ser pedido de novo em até 5 minutos para dar acerto, e o cache responde só cerca de três textos em cinco: o design ainda passa, mas custa cerca de US$ 32.216 por mês.
- **"Modo da API" Lote no segundo card.** Metade do preço do token e nenhum limite por minuto, para trabalho que pode esperar horas. Uma chamada em lote para um texto falharia: há um comprador esperando por ela.
- **Concorrência por instância 64.** Um Worker segura seu slot durante toda a chamada, cerca de 17 s para uma descrição, então os 8 slots por instância padrão deixariam a importação na fila. 64 está dentro do que os slots de um worker podem subir de graça.

O desafio de custo não encontrou nenhum design mais barato que passe (o melhor foi 99% da referência): quase toda a conta são tokens, o cache já responde o que se repete, e as descrições já estão no preço de lote.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum manda tudo para um único card Claude API em tempo real: o App Server o chama para todo texto, e os Workers o chamam para toda descrição. Custa cerca de US$ 71.547 por mês e passa em "Um dia normal" com um p95 de cerca de 1.879 ms: 318.000 tokens por minuto cabem abaixo de 450.000.

A liquidação a quebra. A cerca de 1,27 milhão de tokens por minuto, o token bucket (a cota de um minuto) se esgota dentro do primeiro minuto da liquidação, e daí em diante a maioria das chamadas recebe um 429. Cerca de 30,1% das requisições falham, e cerca de 196 descrições se perdem depois das novas tentativas. A importação também a quebra: só as descrições passam do limite, as chamadas dos Workers recebem 429, e cerca de 353 descrições se perdem.

Cada solução sozinha não basta:
- **O cache sem a API de lote** (descrições no card em tempo real) passa na liquidação e reprova na importação: cerca de 215 descrições se perdem.
- **A API de lote sem o cache** passa na importação e reprova na liquidação com cerca de 21,5% de erros: quatro vezes os textos, todos mandados ao modelo, dão cerca de 840.000 tokens por minuto.

A questão é esta: na frente de um modelo hospedado, cada requisição repetida que você responde a partir de um cache são tokens que você não gasta e limite que você preserva, e quando uma resposta nunca muda, guarde-a pelo máximo de tempo que puder. Trabalho que pode esperar nem deveria estar no limite em tempo real.

## O que o simulador deixa de fora

A qualidade da tradução não é simulada, e uma mudança de glossário que deixaria traduções antigas erradas também não (aqui uma tradução nunca fica desatualizada). A janela de entrega da API de lote não é simulada como tempo: uma chamada em lote leva o mesmo tempo que uma em tempo real, e uma chamada em lote para uma requisição pela qual alguém está esperando falha. A persistência do Redis não é simulada, então um cache que reinicia volta vazio. Os preços são os preços didáticos do registro para um modelo hospedado da classe Sonnet, e o card aceita qualquer limite que você digitar, e é por isso que o problema os fixa.

## Coisas para testar

- Volte o TTL da referência para 300 s e rode "Um dia normal". Compare o custo do card em tempo real.
- Aponte os Workers para o card em tempo real e rode o teste de importação. Observe quando os 429 começam.
- Remova o cache e rode a liquidação. Calcule os tokens por minuto a partir de 180 tokens × 77,6 textos por segundo.
