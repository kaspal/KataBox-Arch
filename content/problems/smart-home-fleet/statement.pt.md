# Frota de casa inteligente

## O produto

Você cuida da nuvem por trás de uma marca de dispositivos de casa inteligente: tomadas, termostatos, lâmpadas e sensores de porta. 3.000.000 deles estão online à noite. Cada um mantém uma conexão MQTT com os seus brokers, que é como sua plataforma chega até ele, e informa suas leituras (potência, temperatura, porta aberta ou fechada) à sua plataforma a cada poucos minutos. As leituras vão para um banco de séries temporais, de onde o app desenha os gráficos.

As pessoas também controlam seus dispositivos por um app de celular: acender as luzes, ajustar o aquecimento. Um comando é registrado em um banco de dados e enviado ao dispositivo, que o confirma (MQTT QoS 1); então o comando é marcado como entregue. Um comando que nunca chega, ou um celular que espera segundos por uma resposta, é do que os usuários reclamam. E quando um nó de broker reinicia para uma atualização, os dispositivos nele precisam encontrar o caminho de volta sem derrubar os outros.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 6.000 requisições/s e 3.000.000 de dispositivos conectados |
| Latência p95 | 500 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Dispositivos conectados | 95% ou mais em todo segundo |
| Comandos perdidos ou enviados à fila de mensagens mortas | nenhum |
| Orçamento | US$ 1.900 por mês |

## O tráfego

Há três tipos de requisição:

- **Dispositivos online**. 3.000.000 de dispositivos mantêm uma conexão MQTT com um broker IoT. Todos estão conectados desde o início. Uma instância EMQX aguenta até 1.000.000 de conexões e aceita até 10.000 novas por segundo. Uma conexão recusada conta como erro, e o dispositivo tenta de novo depois do backoff de reconexão (1 s por padrão). Os brokers também levam cerca de 600 mensagens por segundo até os dispositivos.
- **Enviar uma leitura** (90% das requisições, 5.400 por segundo). Passando por cards de borda opcionais até um serviço de ingestão de telemetria, um App Server, que a grava em um banco de séries temporais.
- **Enviar um comando a um dispositivo** (10%, 600 por segundo). Do app de celular, passando por cards de borda opcionais, até a Command API, um App Server, que registra o comando em um banco de dados SQL. Então o comando é enviado ao dispositivo, a confirmação do dispositivo é aguardada, e o comando é marcado como entregue no banco de dados. A API pode entregar a entrega a um broker e a um worker depois de registrar o comando, ou fazê-la ela mesma. A latência é medida até o comando ser marcado como entregue.

A ida e volta até um dispositivo, com a confirmação dele, leva cerca de 120 ms na mediana e até cerca de 800 ms (uma rede doméstica é lenta e variada). Ela é a chamada externa `devices` nas rotas.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **Um nó de broker reinicia para uma atualização** e **As redes domésticas ficam lentas**. Seu design precisa passar nos três.
