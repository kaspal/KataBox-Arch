## 1

Quem chama e tem uma resposta em cache não precisa do registro, e também não fica sabendo das mudanças. O que o TTL decide quando o registro está fora do ar, e o que ele decide quando a instância por trás da resposta está morta?

## 2

Cada falha empurra o TTL para um lado. Durante uma queda do registro, quem chama e tem a resposta expirada não consegue procurar o Pricing de novo, então um TTL muito mais curto que a queda faz quase todos falharem. Depois que uma instância morre, quem chama continua chamando-a até a resposta expirar, então um TTL de vários minutos continua falhando por minutos. Procure um TTL entre os dois: mais longo que a queda de 20 s, e curto o bastante para mover todos bem antes de um minuto.

## 3

Use um cartão DNS Route 53 como registro, com Roteamento em Failover e um TTL de 30 s. Ligue-o primeiro ao App Server principal em Go em us-east, depois à reserva em us-west; os dois gravam no Price DB (PostgreSQL) em us-east. Dê 4 instâncias à reserva: cada cotação dela prende um slot por cerca de 150 ms.
