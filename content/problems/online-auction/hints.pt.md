## 1

Nos últimos segundos de um leilão, tudo acontece ao mesmo tempo: mais visualizações de página, mais lances nos mesmos poucos itens e um novo maior lance para enviar a cada espectador depois de cada um. Qual desses cresce em um cartão que você dimensionou para uma noite normal, e o que decide qual de dois lances no mesmo instante ganha?

## 2

Ler o maior lance e depois gravar o seu deixa uma brecha na qual outro lance lê o mesmo maior lance. O banco de dados precisa comparar e gravar em um único passo, para que um lance só seja guardado se ainda for maior. E um gateway WebSocket envia só um certo número de mensagens por segundo: quando o encerramento multiplica os novos maiores lances, os gateways precisam acompanhar o pico, não só manter as conexões.

## 3

Coloque um AWS ALB na frente de 6 App Servers em Go, com um Cache Redis na frente do PostgreSQL para as páginas dos leilões. No cartão do PostgreSQL, ative "Escritas condicionais (verificar e gravar em um passo)". Dê 9 instâncias ao gateway de push Socket.IO: cada uma envia 50.000 mensagens por segundo, e no encerramento o site envia 300.000.
