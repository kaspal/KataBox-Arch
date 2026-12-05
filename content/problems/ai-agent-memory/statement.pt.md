# Armazenamento de memória para agentes

## O produto

Você opera a camada de memória de um agente pessoal de IA com 20 milhões de usuários. A cada turno, o runtime do agente pede três coisas ao seu serviço de memória. Ele recupera as memórias de longo prazo: fatos que o usuário contou semanas atrás ("sou alérgico a amendoim", "minha irmã mora em Lyon"), encontrados pelo significado com uma busca vetorial. Ele carrega os turnos recentes da sessão, o episódio em que está no meio, pelo id da sessão. E, depois do turno, ele salva o novo turno. O runtime do agente calcula o embedding da consulta por conta própria, então o seu serviço nunca chama um modelo.

Os usuários também configuram rotinas ("todo dia útil às 9:00, planeje o meu dia"). Uma rotina é um agente que executa várias etapas de planejamento, e cada etapa recupera memórias.

## O que você precisa atender

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 2.500 por mês |

## O tráfego

- **Recuperar memórias de longo prazo** (35%). A requisição pode passar por um load balancer, chega aos seus App Servers, e o App Server busca em um Vector Database as 20 memórias mais próximas do usuário. A chave da requisição é o usuário.
- **Carregar os turnos recentes da sessão** (40%). O App Server pode primeiro ler um cache (cache-aside) e, em caso de falha de cache, lê o episódio de um armazenamento de dados pelo id da sessão. Há cerca de 5 milhões de sessões ativas, algumas muito mais movimentadas que outras (uma popularidade Zipf de 0,9); um episódio tem cerca de 8 KB.
- **Salvar um turno** (25%). O App Server grava o turno (cerca de 4 KB) no armazenamento que guarda os episódios e então, se o design tiver um cache, grava-o lá também, para que o próximo carregamento o veja.

Há cerca de 800 milhões de memórias de longo prazo no total (40 por usuário): defina "Vetores (milhões)" nos seus cartões Vector Database como 800. No simulador, o tempo de uma busca cresce com o logaritmo dos vetores que cada shard guarda, e um pouco com o número de shards cujas respostas ela mescla: sobre 800 milhões de vetores, leva cerca de 30 ms em um shard, e cerca de 29,5 ms divididos em 4. Cada shard executa 16 buscas ao mesmo tempo, e as memórias de um dado usuário ficam todas em um shard. Um App Server mantém o seu slot enquanto as suas chamadas durarem.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê apenas o nome dele: **Às 9:00, as rotinas agendadas planejam para todos os usuários**. O seu design precisa passar nos dois.
