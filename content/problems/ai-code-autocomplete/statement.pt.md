# Autocompletar código enquanto você digita

## O produto

Você constrói o autocompletar de um editor de código usado pelos desenvolvedores de uma grande empresa. Enquanto alguém digita, o editor envia o código antes do cursor (o prefixo) para o seu backend e mostra o resto da linha em cinza; o Tab aceita. Uma sugestão só é útil se aparecer antes da próxima tecla, então a ida e volta inteira tem um orçamento de cerca de 150 ms. O código não pode sair da conta de nuvem da própria empresa, então você mesmo roda um modelo de código pequeno de pesos abertos, com vLLM, em GPUs alugadas por mês. Perto do prazo de um release, todo mundo digita ao mesmo tempo, e servidores de GPU falham.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.500 sugestões/s |
| Latência p95 | 150 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 7.000 por mês |

## O tráfego

- **Sugerir o resto da linha** (100%). A requisição pode passar por um load balancer, chega aos seus App Servers, pode ser respondida por um cache (cache-aside) e, caso contrário, vai para um cartão Model Inference pedir uma sugestão. Uma requisição envia cerca de 800 tokens de código ao modelo (2.000 no p95) e recebe de volta uma sugestão curta de cerca de 10 tokens (30 no p95).

O mesmo prefixo volta de novo e de novo: um desenvolvedor apaga um caractere e digita de novo, e o mesmo código repetitivo (imports, as primeiras linhas de um teste, o cabeçalho de um loop) é digitado na empresa inteira. Em uma hora há cerca de 15 milhões de prefixos distintos, e alguns deles são digitados muito mais vezes que o resto (uma popularidade Zipf de 0,6). A sugestão para um prefixo idêntico pode ser reaproveitada, e uma sugestão em cache ocupa cerca de 1 KB.

O editor espera no máximo 2 s por uma sugestão. Uma requisição que falhou pode ser repetida pelo editor (as Novas tentativas do cartão Client) depois de uma espera curta.

## Suas GPUs

Use cartões Model Inference **vLLM on GPU** para o seu modelo de código pequeno, e defina as velocidades dele em cada cartão: **Tempo até o primeiro token** 15 ms, **Velocidade do prompt** 50.000 tokens por segundo e **Velocidade de saída** 500 tokens por segundo. O primeiro token chega depois de 15 ms mais o tempo de ler o prompt; depois, uma sugestão sozinha é escrita a 500 tokens por segundo.

O vLLM agrupa em lotes: uma GPU escreve até **Slots de lote por GPU** sugestões ao mesmo tempo, mas cada sugestão do lote deixa as outras mais lentas. Com o lote cheio, cada uma é escrita na metade da velocidade. Uma requisição que encontra todos os slots ocupados espera. O seu modelo e a memória de trabalho dele cabem no máximo para **64 sugestões ao mesmo tempo em uma GPU**: mantenha os Slots de lote por GPU em 64 ou menos.

Um cartão vLLM é um pool de servidores de GPU implantados juntos (um node pool, um rollout); as **Instâncias** dele são as suas GPUs, cada uma com a própria cópia do modelo. Um pool pode falhar inteiro, por exemplo depois de uma atualização de driver ruim. Cada GPU custa US$ 734 por mês.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você só vê os nomes deles: **Um horário de pico: quatro vezes mais digitação** e **Um cartão de GPU é perdido**. Um horário de pico real dura uma hora; o teste roda um minuto com quatro vezes o tráfego, tempo suficiente para qualquer fila aparecer. O teste da GPU admite 2% de erros e 98% de disponibilidade. O seu design precisa passar nos três.
