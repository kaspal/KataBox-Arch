# Solução comentada

## Para onde vai a carga

Dez chamadas por segundo é pouco tráfego para os servidores. O que se esgota primeiro é a conta do provedor: 1.000.000 de tokens por minuto, divididos entre vinte clientes. Uma chamada típica tem cerca de 700 tokens de entrada e 150 de saída, cerca de 850 tokens, então um dia normal gasta cerca de 10 × 850 × 60 ≈ 510.000 tokens por minuto pelas médias, um pouco mais na prática porque as chamadas longas puxam a média para cima. O limite de requisições está longe: 10 × 60 = 600 de 4.000 por minuto.

O plano de cada cliente, de 60.000 tokens por minuto, equivale a 1.000 tokens por segundo. Em um dia normal um cliente envia cerca de 0,5 chamada por segundo, cerca de 425 tokens por segundo: bem dentro do plano.

No teste do agente fora de controle, o agente de um cliente envia 60 vezes o tráfego habitual, cerca de 30 chamadas por segundo. Com as 9,5 dos outros dezenove clientes, são cerca de 39,5 × 850 × 60 ≈ 2.000.000 de tokens por minuto, o dobro da conta. O limite do provedor é um bucket que guarda a cota de um minuto, então ele dura cerca de um minuto e depois recusa o que vier, de qualquer cliente.

Os registros de uso são pequenos, mas cada um é uma escrita separada no warehouse: cerca de 100 ms no Worker e cerca de 300 ms no warehouse.

## O design de referência

Os apps dos clientes (Timeout 30.000 ms, porque uma resposta longa leva vários segundos) chamam um API Gateway LiteLLM. O gateway está conectado a um Rate Limiter, Redis token bucket, com a Contagem em Tokens (prompt + resposta), Limite de 1.000 tokens por segundo (os 60.000 por minuto do plano) e Rajada de 15.000 tokens. O limitador mantém um bucket por chave de API. Cada chamada tira dele os próprios tokens de prompt e de resposta, então o limite é o próprio plano, não um palpite de quantas chamadas o plano vale. A Rajada equivale a 15 segundos de um plano: as chamadas de um cliente comum chegam ao acaso, e às vezes algumas longas vêm próximas umas das outras. Com uma Rajada de 5.000, cerca de 0,93% das chamadas comuns recebem um 429 em um dia normal, e a disponibilidade cai abaixo de 99,9%.

Atrás do limitador, um App Server Go (2 instâncias) chama um cartão Claude API, limitado às 4.000 requisições e 1.000.000 de tokens por minuto da conta, responde ao cliente e publica o registro de uso da chamada em um Stream Apache Kafka (6 partições). Um Worker Celery (2 instâncias) consome o Stream e grava cada registro em um Data Warehouse ClickHouse.

Custa cerca de US$ 98.764 por mês, 76% do orçamento. Quase tudo são tokens: US$ 97.911 para a Claude API. O ClickHouse custa US$ 250, o Kafka US$ 153, o gateway, o App Server e o Worker US$ 140 cada, e o limitador US$ 30. Um dia normal tem p95 de cerca de 5,9 s da chamada até o uso registrado, nenhum erro e nada perdido. O App Server fica cerca de 25% ocupado, o Worker cerca de 27%, o warehouse cerca de 39%.

"O agente de um cliente chama a API em loop" roda por 120 segundos com esse cliente a 60 vezes o seu tráfego. O bucket dele deixa passar 1.000 tokens por segundo e recusa o resto, o que conta como sucesso. O modelo recebe o tráfego dos outros dezenove clientes mais no máximo 60.000 tokens por minuto do loop: cerca de 485.000 + 60.000 ≈ 545.000 tokens por minuto pelas médias, bem abaixo da conta. Não há erros, e o p95 fica em cerca de 5,6 s.

"O warehouse de cobrança fica inacessível por 30 s" para o warehouse aos 20 segundos. Esse teste permite um p95 de 90 s, porque as faturas são geradas no fim do mês e um registro atrasado não é problema; um perdido, sim. Os clientes não percebem: o App Server publica no Kafka e responde. As escritas do Worker falham, e o Stream mantém cada registro no seu log e tenta de novo até o warehouse voltar. Nada se perde, não há erros, e o p95 fica em cerca de 47,4 s. Com uma Queue RabbitMQ no lugar do Stream, um registro desiste depois das suas 3 novas tentativas: cerca de 195 registros de uso se perdem, chamadas que você pagou e não pode cobrar.

Para o desafio de custo não há meta: a busca não encontrou nada mais barato que a referência por uma margem útil (a melhor prova custou 100% dela). Os tokens são 99% da conta, e todo design paga pelos mesmos tokens em um dia normal.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design sem o limitador: o gateway envia as chamadas direto ao App Server. Custa cerca de US$ 98.734 e passa em "Um dia normal" e na queda do warehouse exatamente como a referência.

No teste do agente fora de controle, nada fica entre o loop e a conta. Quando a cota do minuto se esgota, o provedor recusa chamadas com 429, e os dezenove clientes que não fizeram nada de errado perdem suas chamadas junto com as do agente fora de controle. O teste termina com cerca de 30,6% de erros. Os registros de uso de todas as chamadas que passaram se acumulam atrás das 6 partições do Stream, então o p95 da chamada até o uso registrado também passa de um minuto (cerca de 94,8 s). A conta também cresce: precificada como um mês, essa execução custa cerca de US$ 233.298, contra US$ 99.069 da referência no mesmo teste, e a maior parte dos tokens a mais está além do plano do cliente.

Um limite de requisições em vez de tokens não se encaixa em um plano por tokens. Uma Contagem em Requisições com Limite de 1 chamada por segundo e Rajada de 5 recusa cerca de 0,16% das chamadas comuns em um dia normal (bastam algumas chamadas próximas umas das outras), e ainda deixa um cliente com prompts longos gastar mais tokens que o seu plano.

A lição é esta: uma conta de provedor compartilhada é um recurso compartilhado, e o provedor não consegue distinguir seus clientes. Só a sua borda consegue. Segure cada cliente no seu plano ali, na própria unidade do plano, e verifique se todo o tráfego normal mais um cliente na sua cota ainda cabe na conta. Depois meça o que você deixa passar em um caminho que mantém todo registro, porque uma chamada que você não pode cobrar é a conta do provedor sem a sua receita.

## O que o simulador deixa de fora

O Rate Limiter tira do bucket os tokens de prompt e de resposta de uma chamada quando ela chega, como se soubesse de antemão o tamanho da resposta; um gateway real conta o prompt de início e acerta a resposta depois da chamada. Um cartão de gateway não consegue chamar um modelo no simulador, então um App Server faz a chamada. O registro de uso é gravado uma linha por vez; um carregador real agrupa linhas em inserts maiores, que um warehouse aguenta muito melhor. Registros duplicados (uma escrita que deu certo mas cuja resposta se perdeu, e depois foi tentada de novo) não são simulados; uma tabela de cobrança real precisa de um id de chamada único para removê-los. A faturação mensal, os níveis de plano e o preço do excedente não são simulados. Os preços são os preços didáticos do registro para a Claude API (US$ 2 por milhão de tokens de entrada e US$ 10 por milhão de tokens de saída), e os tokens de uma execução são precificados como se o pico durasse um mês.

## Coisas para testar

- Remova o Rate Limiter e execute o teste do agente fora de controle. Calcule quando o minuto de tokens da conta se esgota com cerca de 2.000.000 de tokens por minuto de demanda.
- Defina a Rajada do limitador em 5.000 e execute "Um dia normal". Veja quais chamadas são recusadas.
- Substitua o Stream Kafka por uma Queue RabbitMQ e execute a queda do warehouse. Depois aumente o "Máximo de novas tentativas" da Queue e veja até onde isso leva você.
