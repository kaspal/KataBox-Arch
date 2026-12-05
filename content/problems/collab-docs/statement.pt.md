# Documentos colaborativos

## O produto

Você cuida de um editor de documentos em que várias pessoas podem trabalhar na mesma página ao mesmo tempo. Enquanto um documento está aberto, o editor mantém um WebSocket com um dos seus servidores de sincronização, e cada tecla digitada sai como uma pequena edição. Duas pessoas no mesmo documento podem estar conectadas a servidores de sincronização diferentes, e mesmo assim cada uma precisa ver a digitação da outra quase no momento em que acontece. De tempos em tempos o editor também salva um snapshot completo do documento, para que nada se perca se todos o fecharem. Quando o cursor da outra pessoa congela ou as palavras dela chegam segundos atrasadas, escrever junto deixa de funcionar.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 6.000 mensagens/s |
| Latência p95 até a conclusão | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.400 por mês |

## O tráfego

Os dois tipos de mensagem chegam por um WebSocket, passando por um componente de borda, a um servidor de sincronização, que é um App Server.

- **Digitar uma edição** (90%). O servidor de sincronização publica a edição em um broker. Todo servidor de sincronização que tem editores daquele documento precisa recebê-la, para repassá-la a eles. Uma edição conta como concluída quando chegou aos servidores de sincronização, não quando o primeiro a aceita, e sua latência é medida até esse ponto.
- **Salvar um snapshot** (10%). O servidor de sincronização grava uma cópia do documento, cerca de 16 KB, em um banco de dados.

Há cerca de 100.000 documentos abertos no pico. Planeje o custo do broker com tanto cuidado quanto a velocidade dele: um card Pub/Sub cobra por cada mensagem que transporta, e as edições são a maior parte do tráfego.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia de trabalho normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê só os nomes deles: **500 editores em um só documento** e **Um servidor de sincronização cai**. Seu design precisa passar nos três.
