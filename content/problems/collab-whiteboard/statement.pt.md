# Quadro branco colaborativo

## O produto

Você opera um quadro branco online para equipes. As pessoas abrem um quadro no navegador e desenham nele juntas: post-its, setas, traços à mão livre. Todo mundo em um quadro vê o cursor de todos os outros se mexer e cada traço aparecer enquanto é desenhado. O navegador agrupa os próprios movimentos de cursor e traços e envia cerca de uma atualização por segundo, e a plataforma repassa cada atualização a todas as outras pessoas no mesmo quadro.

No pico, 60.000 pessoas estão com um quadro aberto. Um quadro tem 4 pessoas em um dia típico. Quando uma atualização chega atrasada, os cursores pulam e os traços aparecem aos trancos, e desenhar junto deixa de funcionar.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3.000 requisições/s e 60.000 conexões abertas |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 2.800 por mês |

## O tráfego

Há três tipos de requisição:

- **Pessoas com um quadro aberto**. 60.000 navegadores mantêm uma conexão WebSocket, através de um Load Balancer, com um WebSocket Gateway. Cada um recebe as atualizações das outras pessoas no seu quadro: com 4 pessoas em um quadro, 3 atualizações por segundo, então os gateways enviam 180.000 mensagens por segundo no total. Para uma pessoa, a latência é o tempo para entregar uma atualização.
- **Desenhar um traço** (80% das requisições, 2.400 por segundo). Pelo WebSocket, através do Load Balancer, até o Board service, um App Server. Ele salva o traço em um banco de dados e o publica em um broker; um serviço de relay do outro lado o repassa em direção aos gateways do quadro. A latência dele é medida até o relay recebê-lo. Há 200.000 quadros.
- **Abrir um quadro** (20%, 600 por segundo). Pelo WebSocket até o Board service, que lê o quadro do banco de dados. Alguns quadros são abertos com muito mais frequência que outros (Zipf 0,8).

Uma instância de gateway Socket.IO mantém até 100.000 conexões e envia até 50.000 mensagens por segundo.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma jornada de trabalho normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas o nome dele: **Dia de workshop: os quadros enchem**. Seu design precisa passar nos dois.
