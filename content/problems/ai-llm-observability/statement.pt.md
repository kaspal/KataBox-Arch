# Analytics de uso de um LLM

## O produto

Você opera um assistente de escrita: as pessoas conversam com ele, e o seu backend envia cada mensagem a um modelo de linguagem hospedado e devolve a resposta. As áreas de finanças e de produto querem saber quanto custa cada conversa e quão rápido o modelo responde, equipe por equipe. Então cada mensagem do chat também registra um trace: qual modelo ela chamou, os tokens de entrada e de saída, quanto tempo levou e quanto custou. Os traces vão para um Data Warehouse, onde os dashboards de analytics os leem. Finanças cobra cada equipe a partir desses traces, então nenhum pode se perder: uma mensagem cujo trace não pode ser registrado conta como falha. Os dashboards, porém, podem estar alguns minutos atrasados. A pessoa no chat não pode esperar por eles.

## O que você precisa atender

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 5 mensagens/s |
| Latência p95 (a resposta inteira) | 12 s ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 110.000 por mês |

## O tráfego

- **Enviar uma mensagem no chat** (100%). A requisição pode passar por um load balancer e chega aos seus App Servers, que chamam um cartão Model Inference para obter uma resposta de chat. Uma mensagem envia cerca de 800 tokens ao modelo (1.600 no p95) e recebe cerca de 300 tokens de volta (600 no p95). Então o seu trace vai para o Data Warehouse de uma de duas formas: o próprio App Server o grava lá, ou publica o trace em um Stream, e o consumidor do Stream (um Stream Processor ou um worker) o grava no data warehouse. O p95 é medido na resposta do chat: da mensagem até o momento em que o App Server responde.

Uma resposta leva vários segundos para chegar por inteiro, então a janela do chat (o cartão Client) espera até 30 s por ela: defina o Timeout do Client como 30.000 ms.

A sua conta do modelo permite 4.000 requisições e 2.000.000 de tokens por minuto: o simulador as aplica a todo cartão Claude API (o Inspector as mostra, somente leitura). Um data warehouse é feito para grandes varreduras, não para escritas pequenas: gravar um trace ocupa um slot do data warehouse por cerca de 300 ms. Um data warehouse Snowflake tem 8 slots por instância e só é cobrado enquanto roda.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê apenas os nomes deles: **Dia de lançamento: 4 vezes o tráfego durante 2 minutos** e **O data warehouse fica lento: cada escrita leva 8 s a mais durante 40 s**. Um lançamento real dura horas; o teste roda 2 minutos. O seu design precisa passar nos três.
