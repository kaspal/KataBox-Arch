# Legendas de imagens em lote

## O produto

Você cuida de um marketplace de fotos de banco de imagens. Os fotógrafos enviam cerca de um milhão de fotos novas por dia, e toda foto precisa de uma legenda curta: o índice de busca a usa, e também o texto alternativo que os leitores de tela leem. Um modelo de visão escreve as legendas. Uma foto entra à venda assim que é enviada; sua legenda pode chegar a qualquer momento antes de o índice de busca do dia seguinte ser construído, então nenhuma pessoa espera por nenhuma chamada específica.

A empresa definiu um orçamento mensal para as legendas, e o modelo é quase todo ele.

**Tempo em escala.** Uma legenda real pode chegar com um dia de atraso. O simulador roda minutos, então "antes do índice de amanhã" vira "em até 60 segundos depois de entrar na fila". O tráfego e os tamanhos em tokens são reais.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Fotos para legendar | 12 fotos/s |
| Prazo (p95, de entrar na fila até a legenda guardada) | 60 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Fotos perdidas | nenhuma |
| Fotos na dead-letter | nenhuma |
| Orçamento | US$ 80.000 por mês |

O custo mensal é quanto o ritmo da execução custaria se continuasse por um mês inteiro, a mesma regra de todos os outros problemas. Os preços dos tokens são os preços didáticos do registro.

## O tráfego

- **Legendar uma foto nova** (100%). Um Scheduler publica cada foto nova em uma Queue. Um Worker a pega da Queue, lê a foto do Object Storage, a envia para um card Model Inference (um modelo de chat que lê imagens) e grava a legenda em um NoSQL Store. O tempo medido vai do momento em que a foto entra na fila até sua legenda ficar guardada.

Uma foto é redimensionada antes de ser enviada, então ela sempre custa cerca de 1.600 tokens de prompt (1.700 no p95, com as instruções). Uma legenda tem cerca de 60 tokens (120 no p95). A conta do provedor do modelo permite 10.000 requisições e 4.000.000 tokens por minuto (o "Limite de requisições por minuto" e o "Limite de tokens por minuto" do card): o simulador os aplica a todo card Claude API (o Inspector os mostra, somente leitura). Um Worker mantém seu slot durante toda a chamada ao modelo.

Quando uma chamada falha, a Queue tenta a foto de novo depois de um backoff, até o seu "Máximo de novas tentativas". Uma foto que falha em todas as novas tentativas vai para uma Dead-Letter Queue se houver uma ligada à Queue; senão ela se perde. Uma foto na Dead-Letter Queue nunca recebeu legenda, então o juiz a conta: nenhuma é permitida.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Os uploads de um dia normal**: 12 fotos por segundo durante dois minutos.

Mais dois testes são ocultos, e você vê só os nomes: **O dobro de uploads depois de um feriado** e **O provedor do modelo cai por 30 s**. Seu design precisa passar nos três.
