# Resumir uma fila acumulada de documentos

## O produto

A sua empresa mantém um grande arquivo de documentos, e a página de busca quer um resumo curto ao lado de cada um. Toda noite um job agendado pega os documentos que chegaram durante o dia e pede a um modelo de linguagem hospedado que resuma cada um deles. Ninguém lê os resumos até a manhã seguinte, então nenhuma pessoa espera por nenhuma chamada específica. O que importa é que a fila acumulada inteira fique pronta dentro do prazo, sem erros e sem documentos perdidos, e que a conta de tokens continue razoável.

**Tempo em escala.** Uma fila acumulada real é resumida durante a noite, ao longo de horas. O simulador roda minutos, então o problema está reduzido: a fila acumulada chega nos primeiros 30 segundos de uma execução de dois minutos, e "até de manhã" vira "em até 45 segundos depois de entrar na fila". Os limites por minuto do provedor do modelo são mantidos no tamanho real, então o que você precisa acertar é a fila acumulada contra o limite.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Fila acumulada | 15 documentos/s por 30 s (450 documentos) |
| Prazo (p95, da entrada na fila até o resumo) | 45 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Documentos perdidos | nenhum |
| Documentos na fila de mensagens mortas | nenhum |
| Orçamento | US$ 25.000 por mês |

O custo mensal é quanto o ritmo da execução custaria se continuasse por um mês inteiro, a mesma regra de todos os outros problemas. Os preços de token são os preços didáticos do registro.

## O tráfego

- **Resumir um documento** (100%). Um Scheduler publica cada documento em uma Queue. Um Worker o retira da Queue e chama um cartão Model Inference (um modelo de chat). O tempo medido vai do momento em que o documento entra na fila até o resumo ficar pronto.

Um documento tem cerca de 600 tokens (1.200 no p95), e o seu resumo cerca de 100 tokens (200 no p95). A conta do provedor do modelo permite 4.000 requisições e 400.000 tokens por minuto em tempo real (o "Limite de requisições por minuto" e o "Limite de tokens por minuto" do cartão); esses são os limites da sua conta, e você não pode aumentá-los para este job: o simulador os aplica a todo cartão Claude API (o Inspetor os mostra, só para leitura). Uma chamada acima de um limite é recusada com um HTTP 429. Um Worker mantém o seu slot durante a chamada inteira ao modelo.

Quando uma chamada falha, a Queue tenta o documento de novo depois de um backoff, até o seu "Máximo de novas tentativas". Um documento que falha em todas as novas tentativas vai para uma Dead-Letter Queue, se houver uma ligada à Queue; caso contrário, ele é perdido. Um documento na Dead-Letter Queue nunca foi resumido, então o avaliador o conta: nenhum é permitido.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **A fila acumulada desta noite**: 450 documentos entram na fila nos primeiros 30 segundos.

Mais dois testes são ocultos, e você só vê os nomes deles: **Três vezes a fila acumulada** e **O provedor do modelo fica lento**. O seu design precisa passar nos três.
