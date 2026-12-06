# Busca de receitas

## O produto

Você mantém um site de receitas com cerca de 2 milhões de receitas. A caixa de busca é a parte mais movimentada dele: as pessoas digitam uma palavra, "alho", "lentilha", "sem forno", e esperam uma lista de receitas que a mencionem em qualquer lugar do título, dos ingredientes ou do modo de preparo. As receitas vivem em um banco de dados PostgreSQL, e um trabalho noturno pode copiá-las para onde você quiser, então os resultados da busca podem ter um dia de atraso. O que as pessoas não aceitam é uma caixa de busca que fica girando, ou falha, nas noites em que todo mundo está decidindo o que cozinhar.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 600 buscas/s |
| Latência p95 | 800 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Orçamento | US$ 1.000 por mês |

## O tráfego

- **Buscar receitas por uma palavra** (100%). A requisição pode passar por um load balancer e chega aos seus App Servers. Eles podem ler os resultados primeiro de um cache (cache-aside). Em caso de falha de cache, o App Server roda a busca em um Search Index ou no SQL Database, e a resposta preenche o cache. Há cerca de 300.000 buscas diferentes, e as populares recebem uma grande parcela delas (uma popularidade Zipf de 1,0). Uma página de resultados tem cerca de 8 KB.

Onde a busca roda importa:
- **No SQL Database**, uma palavra em qualquer lugar do texto significa `WHERE text LIKE '%garlic%'`. Um índice comum não ajuda com um curinga no início, então cada busca lê todas as linhas: cerca de 2,5 MB de texto de receitas. No simulador, o tempo de um SQL Database cresce com os dados que uma consulta lê, então uma busca leva cerca de 200 ms na mediana, enquanto uma consulta por chave leva 5 ms.
- **Em um Search Index**, as palavras já estão indexadas, e uma busca leva cerca de 20 ms na mediana.

Um card de Search Index é um nó. A sua configuração de **réplicas** é uma anotação que o simulador não modela: para ter uma segunda cópia que continua servindo quando um nó é perdido, adicione outro card de Search Index e una os dois com uma aresta Replicate. As leituras se espalham pelos dois.

Não há serviços externos neste problema.

## Os testes

Dois testes são visíveis. Você pode rodá-los quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.
- **Um nó de busca cai**: o primeiro card de Search Index morre aos 20 s e não volta. Neste teste são permitidos erros de até 2%, e disponibilidade de até 98%, enquanto os health checks percebem o nó morto.

Outro teste é oculto, e você vê apenas o nome: **Domingo à noite: o triplo de buscas, por pratos novos**. O seu design precisa passar nos três.
