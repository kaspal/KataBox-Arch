# Tokens em streaming para 1 milhão de usuários

## O produto

O seu app de assistente para consumidores tem um milhão de pessoas com ele aberto em uma noite de dia útil. O app mantém um WebSocket aberto com os seus gateways, e quando alguém envia uma mensagem, a resposta volta por ele em streaming, token por token. As pessoas julgam o app pela rapidez com que as primeiras palavras aparecem; depois que a resposta está fluindo, elas leem junto. Você mesmo executa um modelo de pesos abertos, com vLLM, em nós de GPU que aluga por mês. A parte mais movimentada da noite traz metade a mais de mensagens por algumas horas.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Usuários com o app aberto | 1.000.000, pelo menos 95% deles conectados |
| Tráfego de pico | 100 mensagens/s |
| Tempo até o primeiro token, p95 | 1 s ou menos |
| Latência p95 (a resposta inteira) | 20 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 28.000 por mês |

## O tráfego

- **Usuários com o assistente aberto**. Um milhão de clientes mantêm um WebSocket com os seus cards WebSocket Gateway. Uma instância de gateway mantém até o seu Máximo de conexões, e não mais do que a sua Memória permite a 20 KB por conexão.
- **Enviar uma mensagem e receber a resposta em streaming** (100% das mensagens). A mensagem chega pelo WebSocket, o gateway a passa para os seus App Servers, e eles chamam um card Model Inference para obter uma resposta de chat. Um App Server mantém o seu slot até a resposta inteira ter sido transmitida. Uma mensagem envia cerca de 1.000 tokens ao modelo (a conversa até ali; 2.000 no p95) e recebe de volta uma resposta típica de cerca de 300 tokens (700 no p95). Uma resposta leva vários segundos para ser transmitida, então o app espera por ela até 60 s: defina o Timeout do Client como 60.000 ms.

## As suas GPUs

Use cards Model Inference **vLLM on GPU** e mantenha as velocidades do card: o primeiro token chega depois de 200 ms mais a leitura do prompt a 5.000 tokens por segundo, e então uma resposta sozinha é escrita a 80 tokens por segundo. Uma GPU escreve até **Slots de lote por GPU** respostas ao mesmo tempo, e cada resposta no lote deixa as outras mais lentas: com um lote cheio, cada uma é escrita à metade da velocidade. Uma mensagem que encontra todos os slots ocupados espera, e essa espera faz parte do seu tempo até o primeiro token. O seu modelo e as conversas dele cabem em no máximo **64 respostas ao mesmo tempo em uma GPU**: mantenha Slots de lote por GPU em 64 ou menos.

Um card vLLM é um pool de nós de GPU; as **Instâncias** dele são as GPUs, e cada uma custa US$ 734 por mês.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico, com um milhão de usuários conectados.

Mais um teste está oculto, e você vê apenas o nome dele: **O pico da noite: 1,5 vez as mensagens durante 3 minutos**. Um pico real dura horas; 3 minutos bastam para qualquer fila aparecer. O seu design precisa passar nos dois.
