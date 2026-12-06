## 1

Divida 6.000 participantes pelo que um servidor de mídia carrega. De quantas instâncias Wowza um MCU de transcodificação precisaria, e quanto elas custariam? E quanto tempo são 7 s de atraso em uma conversa?

## 2

Em uma pequena chamada em grupo ninguém precisa de uma imagem misturada: cada participante pode receber os streams dos outros como estão. Um servidor de encaminhamento (um SFU) carrega muito mais participantes por instância e soma uma fração de segundo. Depois pense nas regiões: quando uma apaga, todo participante precisa caber na outra.

## 3

Coloque cada metade em uma região: um AWS ALB alcançado por uma conexão `ws`, 2 App Servers Go de sinalização e um cartão Amazon DynamoDB, com os dois cartões DynamoDB unidos por uma conexão Replicar. Conecte os clientes direto a um Servidor de mídia LiveKit no modo SFU em cada região, com 15 instâncias cada: 7.500 streams, o bastante para todos em qualquer uma das regiões sozinha.
