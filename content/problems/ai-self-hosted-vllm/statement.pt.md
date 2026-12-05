# Chat nas suas próprias GPUs

## O produto

Você constrói o assistente interno de uma grande seguradora. Os funcionários perguntam a ele sobre apólices, sinistros e procedimentos, e a resposta chega em streaming, palavra por palavra. Os documentos que ele lê não podem sair da conta de nuvem da própria empresa, então você não chama um provedor de modelo hospedado: você roda um modelo de pesos abertos por conta própria, com vLLM, em GPUs que aluga por mês. Os funcionários julgam o assistente primeiro pela rapidez com que as primeiras palavras aparecem. Duas vezes por ano, na época de renovação, o tráfego dobra por horas, e servidores de GPU falham, sim.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20 mensagens/s |
| Tempo até o primeiro token, p95 | 1 s ou menos |
| Latência p95 (a resposta inteira) | 15 s ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 8.000 por mês |

## O tráfego

- **Enviar uma mensagem ao chat** (100%). A requisição pode passar por um Load Balancer, chega aos seus App Servers, e eles chamam um card Model Inference para uma resposta de chat. Uma mensagem envia cerca de 1.000 tokens ao modelo (a pergunta mais os documentos; 2.000 no p95) e recebe de volta uma resposta típica de cerca de 250 tokens (600 no p95).

Uma resposta leva vários segundos para chegar em streaming, então a janela de chat (o card Client) espera até 30 s por ela: defina o Timeout do Client em 30.000 ms.

## As suas GPUs

Use cards Model Inference **vLLM on GPU** e mantenha as velocidades do card como estão: o primeiro token chega depois de 200 ms mais o tempo de ler o prompt a 5.000 tokens por segundo, e então uma resposta sozinha é escrita a 80 tokens por segundo.

O vLLM agrupa em lotes: uma GPU escreve até **Slots de lote por GPU** respostas ao mesmo tempo, mas cada resposta no lote deixa as outras mais lentas. Com um lote cheio, cada resposta é escrita na metade da velocidade. Uma mensagem que encontra todos os slots ocupados espera, e essa espera faz parte do seu tempo até o primeiro token. O seu modelo e a memória das conversas dele cabem em no máximo **64 respostas ao mesmo tempo em uma GPU**: mantenha os Slots de lote por GPU em 64 ou menos.

Um card vLLM é um pool de servidores de GPU que recebe deploy junto (um node pool, um rollout); as suas **Instâncias** são as GPUs dele, cada uma com sua própria cópia do modelo. Um pool pode falhar inteiro, por exemplo depois de uma atualização de driver ruim. Cada GPU custa US$ 734 por mês.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O dobro do tráfego por 2 minutos** e **Um card de GPU cai**. Um pico de renovação real dura horas; o teste roda 2 minutos com o dobro do tráfego, tempo suficiente para qualquer fila aparecer. O teste da GPU permite 2% de erros e 98% de disponibilidade. Seu design precisa passar nos três.
