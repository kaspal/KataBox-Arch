# Solução comentada

## Para onde vai a carga

A 4.000 mensagens/s, cada mensagem passa duas vezes pelo processamento: uma no gateway de quem envia, que a publica, e outra no gateway do destinatário, que a entrega. Entre os dois fica o broker. Um Pub/Sub entrega uma cópia de cada mensagem a cada gateway assinante, O Redis Pub/Sub aqui é um único nó auto-hospedado a US$ 36 por mês, sem tarifa por mensagem, então os gateways são a maior parte da conta. O trabalho por mensagem é pequeno. A parte difícil é manter a entrega funcionando quando um gateway falha e quando a noite fica movimentada.

## O design de referência

Um Network Load Balancer que transporta WebSockets distribui as conexões entre dois cartões de gateway, Gateway A e Gateway B, cada um com 2 instâncias Go. Os dois publicam em um Redis Pub/Sub "message bus" e os dois consomem dele, então o gateway que tiver o destinatário pode entregar.

Isso custa cerca de US$ 341 por mês e tem p95 perto de 28 ms em uma noite normal. Quando o Gateway A cai, as mensagens que ele estava tratando falham e, por um curto período, o Load Balancer continua enviando para ele. Os health checks percebem em 2 a 4 segundos, e as conexões passam para o Gateway B. Cerca de 1,7% das mensagens falham e algumas entregas esperam cerca de um segundo; depois o Gateway B carrega tudo. O design também aguenta o pico da noite.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um único cartão de gateway com 2 instâncias que publica e consome do bus. Em uma noite normal funciona bem, com p95 perto de 26 ms, até um pouco mais rápido que a referência.

Os testes ocultos encontram as falhas. "Um gateway cai" derruba o cartão de gateway aos 20 segundos. Ele permite até 2% de erros e p95 de 2 segundos, porque uma interrupção curta é esperada. Com um só cartão não há para onde mover as conexões, e cerca de 67% das mensagens falham. "Pico da noite" triplica o tráfego por 25 segundos. Duas instâncias não dão conta: suas threads enchem, as mensagens ficam na fila e depois falham, e cerca de 5% se perdem.

## Coisas para testar

- Remova o Gateway B e execute "Uma noite normal". Compare o custo e o p95, e depois pergunte o que o segundo cartão está comprando para você.
- Adicione um terceiro cartão de gateway e derrube um de novo: compare os erros enquanto os health checks se atualizam.
- Reduza cada gateway para 1 instância e veja quão perto do limite uma noite normal chega.
