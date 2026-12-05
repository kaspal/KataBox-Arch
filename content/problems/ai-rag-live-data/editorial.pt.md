# Solução comentada

## Para onde vai a carga

Dois fluxos dividem este design. As perguntas (5 por segundo) são lentas e caras: um embedding, uma busca vetorial e uma chamada ao modelo de chat de cerca de 1.100 tokens, que é quase a conta inteira. As mudanças (20 por segundo) são baratas mas numerosas: uma escrita no banco que o lojista espera, depois um embedding e uma escrita de vetor que ninguém espera, a não ser cada comprador que perguntar sobre aquele produto em seguida.

A atualidade é a latência do segundo fluxo, medida na conclusão: do momento em que o lojista salva até o novo vetor do produto estar no índice. O limite é o mesmo p95 de 10 s das respostas. Então a questão não é se o índice é atualizado, mas quanto tempo uma mudança espera no caminho até lá, em um dia normal e no minuto mais movimentado.

Os testes ocultos pressionam essa espera. "Um grande lojista importa uma nova tabela de preços: seis vezes as mudanças" envia cerca de 120 mudanças por segundo por 90 s. "O stream de mudanças cai por 20 s" derruba o Stream no segundo 20 de um teste de 120 s; o limite dele é um p95 de 30 s, e nenhuma mudança pode se perder.

## O design de referência

O Cliente web chama App Servers Go (2 instâncias). Para uma pergunta, eles chamam um cartão NVIDIA Triton com Tipo de modelo "Embeddings", um cartão vetorial Qdrant com Vetores (milhões) 2 e um cartão Claude API. Para uma mudança, eles escrevem em um catálogo PostgreSQL. As mudanças confirmadas do catálogo vão para um Stream Apache Kafka com 48 partições (change data capture), consumido por um Worker Celery com Concorrência por instância 32, que chama o mesmo cartão de embeddings e escreve o vetor no Qdrant.

Custa cerca de US$ 42.496 por mês: US$ 40.075 dos tokens do modelo de chat, US$ 1.468 das GPUs de embeddings, US$ 260 cada para o catálogo e o banco vetorial, US$ 153 do Stream e US$ 140 cada para os App Servers e os Workers. 71% do orçamento.

Em um dia normal o p95 é de cerca de 2,8 s, definido pelas perguntas; uma mudança chega ao índice em uma fração de segundo. Na importação da tabela de preços os Workers ficam cerca de 41% ocupados e o p95 é de cerca de 0,55 s: agora quase toda requisição é uma mudança, e toda mudança fica atual em cerca de meio segundo. Quando o Stream cai por 20 s, o banco guarda as mudanças confirmadas no log dele (o Buffer de CDC dele guarda 300 s) e as publica quando o Stream volta; os Workers alcançam o atraso, o p95 fica em cerca de 13,3 s, e nenhuma mudança se perde.

Em 20 seeds, o pior teste usou no máximo 50% de um limite (o p95 da queda do stream).

Cada mudança em relação a um padrão tem um motivo:
- **Tipo de modelo "Embeddings"** no cartão Triton: ele é o modelo de embeddings, não um classificador.
- **Vetores (milhões) 2**: o índice guarda cerca de 2 milhões de produtos, e uma busca em menos vetores por shard é mais rápida.
- **48 partições**: um Stream entrega uma mensagem por partição de cada vez, e uma mudança leva cerca de 0,2 s de um Worker (o trabalho do próprio Worker, o embedding e a escrita do vetor). Com as 6 partições padrão, o pipeline dá conta de cerca de 30 mudanças por segundo, o bastante para um dia normal e muito pouco para 120.
- **Concorrência por instância 32**: os Workers passam a maior parte do tempo esperando a chamada de embedding e a escrita, então mais threads por instância não custam nada aqui, e 64 vagas acompanham 48 partições com folga.

O desafio de custo não encontrou nada a 80% deste custo ou menos: os tokens do modelo de chat são cerca de 94% da conta.

## Por que a primeira tentativa falha

Uma primeira tentativa comum mantém o catálogo como fonte da verdade e refaz os embeddings em lote toda noite: o mesmo design, mas o Stream é consumido por um cartão Apache Flink com uma janela Tumbling cuja Duração da janela é de 86.400 s, que gera os embeddings das mudanças do dia quando a janela fecha. Custa mais ou menos o mesmo, cerca de US$ 43.495 por mês.

Ela falha em todos os testes, inclusive no dia normal, porque nenhuma das mudanças de um teste chega ao índice antes de a janela fechar, na noite seguinte. O simulador conta cada uma pela idade dela quando a execução e o esvaziamento terminam, então o p95 fica em cerca de 86 s em um dia normal, cerca de 116 s na importação da tabela de preços e cerca de 144 s na queda do stream: na vida real, seria até um dia. Toda resposta sobre um produto mudado hoje é uma leitura desatualizada.

Fazer streaming das mudanças não basta sozinho. Com CDC e Workers mas os tamanhos padrão (6 partições, Workers com Concorrência por instância 8), o dia normal passa com cerca de 2,8 s e a queda do stream com cerca de 18,3 s, mas a importação da tabela de preços falha: chegam cerca de 120 mudanças por segundo e passam cerca de 30 por segundo, então a fila acumulada cresce durante a importação inteira e o p95 passa de um minuto de novo.

A lição é esta: em RAG sobre dados ao vivo, o índice é uma cópia do banco de dados, e a atualidade dele é uma latência como qualquer outra. Conduza a cópia pelo próprio stream de mudanças do banco para que cada mudança confirmada passe pelo embedding uma vez, no momento em que acontece, e dimensione as partições do stream e os consumidores dele para a maior rajada de mudanças que você espera, não para a média.

## Compromissos

- **CDC ou uma escrita a partir do App Server.** O App Server poderia publicar cada mudança ele mesmo depois do commit. Uma falha entre o commit e a publicação perderia essa mudança para sempre; o CDC lê o log do banco, então uma mudança confirmada é sempre publicada, e o teste de queda do stream mostra ela esperando em vez de sumir.
- **Compartilhar as GPUs de embeddings.** Perguntas e mudanças usam o mesmo cartão de embeddings. Aqui ele está pouco carregado (cerca de 9% ocupado durante a importação); uma importação maior poderia deixar as perguntas dos compradores lentas, e aí um cartão separado para o pipeline de mudanças as protegeria.
- **Um job noturno ainda tem lugar**: refazer todos os embeddings quando você troca o modelo de embeddings. Só não pode ser o jeito como o índice se mantém em dia.

## O que o simulador deixa de fora

O simulador não verifica o que uma resposta diz, então uma resposta desatualizada aparece só como a latência da mudança, não como um preço errado; a execução conta as mudanças não concluídas pela idade quando ela termina, então os 86 s da primeira tentativa representam "até amanhã à noite". Mudanças no mesmo produto mantêm a ordem pelo Stream, como fazem as partições do Kafka com chave por produto; exclusões, e dividir uma descrição longa em vários vetores, não são simuladas. A velocidade do cartão de embeddings é o valor didático do registro para um modelo Triton.

## Coisas para testar

- Volte as partições do Stream para 6 e execute a importação da tabela de preços. Veja a fila acumulada crescer.
- Substitua os Workers pelo cartão Flink noturno e execute "Um dia normal". Compare o p95 com a duração da execução.
- Defina a Concorrência por instância dos Workers em 4 e execute a importação da tabela de preços. Descubra se agora o limite são as partições ou as vagas dos Workers.
