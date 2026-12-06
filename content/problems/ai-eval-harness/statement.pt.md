# Banco de avaliação em escala

## O produto

Você opera o banco de avaliação de uma equipe que lança um assistente construído sobre um modelo de linguagem hospedado. Cada mudança de prompt, mudança de ferramenta e atualização de modelo é pontuada contra um conjunto de casos de teste, e as pontuações vão para um data warehouse, onde dashboards comparam uma execução com a seguinte.

Há dois tipos de avaliação:
- **Testes de fumaça.** Cada pull request executa algumas dezenas de casos rápidos na CI. Um engenheiro está esperando o resultado, e o job de CI dá a cada caso até 30 segundos.
- **A suíte noturna.** Toda noite, um job agendado executa a suíte completa, cerca de 200.000 casos, contra a versão atual. A equipe lê o relatório de manhã; ninguém espera por nenhum caso isolado. Engenheiros em outros fusos horários continuam abrindo pull requests enquanto ela roda.

Os dois tipos de avaliação usam a mesma conta da empresa na API do Claude, que permite 4.000 requisições e 2.000.000 de tokens por minuto em tempo real.

**Tempo em escala.** A suíte noturna real roda por horas. O simulador roda minutos, então o problema é reduzido: os casos da suíte chegam durante dois minutos, e "pronto para o relatório da manhã" vira um p95 de 30 segundos da entrada na fila até a pontuação. Os limites por minuto e o tráfego da CI mantêm o seu tamanho real.

## O que você precisa atender

| Objetivo | Meta |
| --- | --- |
| Testes de fumaça | 4 casos/s |
| Suíte noturna | 60 casos/s enquanto roda |
| p95 (fumaça: a resposta; suíte: da entrada na fila até a pontuação) | 30.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Casos da suíte perdidos ou enviados à dead-letter | nenhum |
| Orçamento | US$ 135.000 por mês |

O p95 é medido sobre os dois tipos juntos. O custo mensal é julgado no teste visível, a mesma regra de todos os outros problemas.

## O tráfego

- **Um caso de teste de fumaça da CI** (4 por segundo). O runner de CI (o cartão Client) chama um App Server, que envia o caso a um cartão Model Inference, grava a pontuação no data warehouse e responde. Um caso de fumaça tem cerca de 600 tokens de entrada (1.500 no p95) e 150 de saída (400 no p95). A resposta pode levar vários segundos, então defina o Timeout do Client como 30.000 ms.
- **Um caso da suíte de avaliação noturna** (60 por segundo enquanto a suíte roda). Um Scheduler publica cada caso em uma Queue. Um Worker o pega, envia a um cartão Model Inference e grava a pontuação no data warehouse. Um caso da suíte tem cerca de 1.200 tokens de entrada (3.000 no p95) e 250 de saída (700 no p95). Ele é marcado como trabalho que pode esperar, então a API em lote pode atendê-lo; um caso de fumaça não é, e uma chamada em modo lote para ele falha.

O "Limite de requisições por minuto" e o "Limite de tokens por minuto" do cartão Model Inference são os limites da sua conta, 4.000 e 2.000.000: o simulador os aplica a todo cartão Claude API (o Inspector os mostra, somente leitura). Uma chamada além deles é recusada com um HTTP 429. Um Worker mantém o seu slot durante a chamada ao modelo e a escrita no data warehouse. Uma escrita no data warehouse ocupa um dos slots dele por cerca de 300 ms.

Quando a chamada de um Worker falha, a Queue tenta o caso de novo depois de um backoff, até o seu "Máximo de novas tentativas". Um caso que falha em todas as novas tentativas vai para uma Dead-Letter Queue, se houver uma ligada à Queue; caso contrário, é perdido. De qualquer forma, ele nunca foi pontuado, então o juiz o conta: nenhum é permitido.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma avaliação curta durante o expediente**: testes de fumaça da CI, mais uma pequena execução da suíte (6 casos por segundo), durante dois minutos.

Mais dois testes são ocultos, e você vê apenas os nomes deles: **A suíte noturna completa** e **A suíte noturna completa em uma noite lenta do provedor**. O seu design precisa passar nos três.
