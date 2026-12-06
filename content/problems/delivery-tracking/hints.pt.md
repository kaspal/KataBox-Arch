## 1

Cada posição substitui a anterior, e ninguém nunca lê uma antiga. Esses dados precisam de um banco de dados feito para manter cada escrita segura por anos? E o que acontece com os seus App Servers enquanto cada escrita espera esse banco de dados?

## 2

Um App Server mantém o seu slot até a sua escrita responder. Uma escrita em banco de dados leva milissegundos; uma escrita em memória leva alguns microssegundos. Quando as escritas dobram em uma noite chuvosa, o armazenamento lento prende todos os slots. Guarde a última posição em um armazenamento em memória, sobrescrita no lugar, e leia-a de lá também. Os gateways de WebSocket já têm espaço para todos os clientes: confira os números.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go que gravam cada posição em um Cache Redis usado como armazenamento (0,5 GB é mais que suficiente) e a leem de lá quando um cliente abre a tela. Envie as conexões WebSocket dos clientes pelo mesmo ALB até um único cartão WebSocket Gateway Socket.IO com as configurações padrão (2 instâncias). Nenhum banco de dados SQL é necessário.
