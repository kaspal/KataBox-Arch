## 1

Dez milhões de conexões que quase nunca levam uma mensagem: o que acaba primeiro em um gateway, a taxa de mensagens ou a memória? E quando um gateway reinicia, para onde vão os usuários dele, e com que rapidez os outros conseguem deixá-los entrar?

## 2

Uma conexão ociosa ainda ocupa cerca de 20 KB, então a memória de um gateway define quantas ele comporta, tanto quanto o seu limite de conexões. Deixe espaço para perder um cartão de gateway inteiro. Depois olhe as reconexões: os sobreviventes aceitam só um certo número de conexões novas por segundo. Se todos os usuários derrubados tentam de novo no mesmo instante, quase todos são recusados, e tentam juntos de novo um segundo depois. Espalhe-os por uma janela larga o bastante para que os sobreviventes deem conta: usuários derrubados ÷ janela ≤ taxa de aceitação dos sobreviventes.

## 3

Use 5 cartões de WebSocket Gateway Phoenix de 3 instâncias, cada uma com Memória em 32 GB (1.000.000 conexões por instância): 15.000.000 slots, e 12.000.000 com um cartão a menos. Perder um cartão derruba 2.000.000 usuários, e as 12 instâncias restantes aceitam 2.000 por segundo cada, 24.000 no total, então defina o Jitter de reconexão do Client em 120 s (cerca de 16.700 por segundo). Atrás deles: 2 App Servers em Go, um armazenamento Redis, um tópico NATS e 3 instâncias de notificador Celery com concorrência de 32.
