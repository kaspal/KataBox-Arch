# Presença para 10 milhões de usuários

## O produto

Você opera a presença de um grande app de mensagens: a bolinha verde que diz que um amigo está online. Enquanto o app está aberto em um celular, ele mantém uma conexão WebSocket com a sua plataforma, e à noite 10 milhões de pessoas o têm aberto. Quase todas essas conexões estão ociosas: um usuário fica sabendo da mudança de status de um amigo só de vez em quando. Quando alguém muda seu status, a mudança é publicada e enviada aos amigos. Um usuário cuja conexão caiu vê bolinhas desatualizadas e não recebe mensagens, então quase todo mundo precisa continuar conectado, mesmo enquanto você faz deploy.

## O que você precisa atender

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 5.000 requisições/s e 10.000.000 conexões abertas |
| Latência p95 | 250 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Usuários conectados | 95% ou mais em cada segundo |
| Orçamento | US$ 2.000 por mês |

## O tráfego

Há três tipos de requisição:

- **Usuários com o app aberto**. 10.000.000 usuários mantêm uma conexão WebSocket aberta, por um load balancer até um gateway WebSocket. Todos estão conectados desde o início. Cada usuário recebe uma mudança de status a cada 200 segundos, mais ou menos, então a plataforma envia 50.000 mensagens por segundo no total. Cada conexão aberta ocupa cerca de 20 KB da memória do gateway. Para um usuário, a latência é o tempo para entregar uma mensagem. Uma tentativa de conexão recusada conta como erro, e o app tenta de novo depois do seu backoff de reconexão (1 s por padrão).
- **Abrir a lista de amigos com as bolinhas de online** (90% das requisições, 4.500 rps). A requisição passa por uma borda opcional até um App Server, que lê o status dos amigos de um armazenamento em memória como o Redis.
- **Mudar meu status** (10%, 500 rps). A requisição passa por uma borda opcional até um App Server, que grava o novo status no armazenamento em memória e publica a mudança. Um Worker do outro lado do tópico a pega e a repassa aos gateways dos amigos. A latência é medida até o Worker terminar.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Outro teste é oculto, e você vê apenas o nome dele: **Um gateway reinicia durante um deploy**. Seu design precisa passar nos dois.
