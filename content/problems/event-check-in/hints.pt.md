## 1

Quando os portões abrem, três vezes mais fãs leem ingressos ao mesmo tempo. Conte o que cada fã custa ao banco de dados: uma leitura para a verificação, depois uma leitura e uma escrita para a liberação. E pense no que acontece quando duas cópias de um mesmo código de barras chegam a duas catracas no mesmo instante.

## 2

Os ingressos válidos desta noite são conhecidos antes de os portões abrirem, e quase não mudam, então as verificações podem vir da memória em vez do banco de dados. Mas cada ingresso é lido só uma vez: um cache que guarda um ingresso por alguns minutos depois de uma falha de cache nunca recebe uma segunda consulta dele. Ele precisa guardar todos os ingressos a noite inteira. A liberação é o único passo que precisa ser exato: uma escrita que só marca o ingresso como usado se ele ainda não foi usado deixa uma cópia entrar e recusa as outras.

## 3

Coloque um AWS ALB na frente de 4 App Servers em Go. Adicione um Cache Redis com espaço para todos os 3 milhões de ingressos (4 GB) e um TTL de 12 horas (43.200 s). No card PostgreSQL, ligue "Escritas condicionais (verificar e gravar em um passo)".
