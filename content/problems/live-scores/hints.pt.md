## 1

Uma conexão aberta custa memória em um gateway, e um gateway pode falhar. Se um card de gateway desaparecer, os outros têm espaço para os torcedores dele? E o que acontece quando todos esses torcedores tentam voltar no mesmo momento?

## 2

Dimensione os gateways para N−1: sem qualquer um dos cards, os demais ainda precisam manter todos os 5.000.000 de torcedores e guardar alguma folga de mensagens para uma rajada de atualizações. Depois espalhe as reconexões. Se todo cliente derrubado tentar de novo ao mesmo tempo, os sobreviventes recusam quase todos, a cada segundo; uma espera aleatória antes de reconectar transforma essa tempestade em um fluxo constante que os gateways conseguem aceitar.

## 3

Use 4 cards WebSocket Gateway Socket.IO atrás de um AWS ALB, cada um com 2 instâncias, Máximo de conexões 1.000.000, Memória 32 GB, Mensagens por segundo 200.000 e Novas conexões por segundo 20.000. Defina o Jitter de reconexão do Client como 20 s. Para as páginas das partidas, 4 App Servers Go com um Cache Redis (TTL 2 s) na frente do PostgreSQL bastam de sobra.
