## 1

O provedor conta tokens por minuto, por chave, e o seu nível já é o mais alto possível. Quantos tokens por minuto o seu pico envia, e quantos o lançamento vai enviar? E quando o único provedor que você chama para de responder, ou começa a recusar chamadas, para onde vai uma mensagem?

## 2

Com 4 vezes o tráfego, uma chave com 1.000.000 de tokens por minuto fica sem tokens depois de uns dois minutos, e a partir daí muitas chamadas são recusadas até a cota do minuto se recompor. Não há nível mais alto, então acrescente capacidade com que você possa contar: mais chaves. Um segundo provedor também é um lugar para onde mandar mensagens quando o primeiro falha ou corta o seu limite, e um cliente que tenta de novo depois de uma espera curta e aleatória transforma uma chamada recusada ou que falhou em uma resposta mais lenta em vez de um erro. Os health checks percebem um provedor que caiu; não percebem um que responde 429.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go. Ligue-os a dois cards Model Inference: um Claude API e um Amazon Bedrock. No cliente Web, defina o Timeout como 30.000 ms, Novas tentativas como 3, o Backoff entre tentativas como 200 ms e o Jitter do backoff como Completo (espera aleatória).
