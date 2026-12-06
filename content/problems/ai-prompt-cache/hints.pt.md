## 1

Compare o que a conta permite com o que chega. Uma chamada usa cerca de 1.200 + 120 = 1.320 tokens. A 25 chamadas por segundo, quanto isso é dos 3.000.000 de tokens por minuto? Agora pergunte o que acontece quando um tipo de requisição cresce trinta vezes.

## 2

O mesmo anúncio no mesmo idioma gera o mesmo prompt, byte a byte, então a resposta do modelo pode ser guardada e entregue ao próximo hóspede. Um cache comum de chave exata basta: não há nada para comparar pelo significado. Os anúncios em destaque são só 400 prompts, então um cache responde quase todos eles, não importa quantos hóspedes os abram. Pense em quanto tempo uma tradução pode ficar no cache.

## 3

Use um card App Server Go (suas 2 instâncias padrão) atrás do Web client, e um card Model Inference Claude API com os padrões. Leia de um Cache Redis com 2 GB de memória e um TTL de 3.600 s, no seu Modo padrão "Chaves exatas". Em uma falha de cache o App Server chama o modelo, e a resposta preenche o cache.
