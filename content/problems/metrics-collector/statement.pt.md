# Coletor de métricas

## O produto

Você opera a plataforma de métricas de um time de engenharia de algumas centenas de pessoas. Um agente em cada um de 9.500 servidores coleta CPU, memória, contagens de requisições e contagens de erros, e a cada 5 segundos envia um lote de amostras ao seu coletor. O coletor as guarda em um Time-Series Database. Dashboards e regras de alerta as leem de volta o dia todo. Se amostras somem, um alerta pode ficar em silêncio durante um incidente real, então a plataforma não pode descartá-las.

A cada poucos meses o mesmo acidente acontece. Um time publica uma mudança que coloca um id de usuário, um id de requisição ou uma URL completa em um rótulo de métrica. Cada valor novo é uma série nova, e o número de séries salta dez vezes em segundos. O time percebe em um dashboard e reverte a mudança, normalmente em cerca de 20 segundos no tempo em escala deste problema.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Latência p95 | 2 s ou menos, do envio até o banco de dados |
| Taxa de erros | 0,1% ou menos |
| Amostras perdidas | nenhuma |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.300 por mês |

## O tráfego

- **Um agente envia um lote de amostras** (95%, cerca de 1.900 por segundo). O lote entra por um App Server, o gateway do coletor. De lá ele pode passar por um stream opcional até um worker, e termina como uma escrita em um Time-Series Database. Sem um stream, o gateway faz a escrita ele mesmo, e o agente espera por ela. A latência é o tempo do envio até a sua escrita no banco de dados (conclusão). Os lotes cobrem 1.500.000 séries ativas.
- **Um dashboard ou uma regra de alerta lê uma série** (5%, cerca de 100 por segundo). Um App Server lê 6 horas de uma série do Time-Series Database.

Mantenha o **limite de séries** no padrão de 1.000.000 por instância em todo card Time-Series Database: esse é o tamanho de nó que o seu time roda. As séries são distribuídas igualmente entre as instâncias. Acima do limite, um nó grava quatro vezes mais devagar, e acima do dobro do limite ele recusa as escritas. Um envio recusado é um erro, e um agente descarta um lote que não conseguiu entregar.

Não há serviços externos neste problema.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.
- **Todos os agentes reiniciam e esvaziam o buffer**: a partir dos 20 s, por 10 s, os envios chegam 3 vezes mais rápido.

Mais um teste está oculto, e você vê apenas o nome dele: **Um deploy adiciona um rótulo com um id de usuário**. Durante esse, as amostras podem chegar atrasadas: um p95 de até 60 s é permitido. Nenhum envio pode falhar, e nenhuma amostra pode se perder. Seu design precisa passar nos três.
