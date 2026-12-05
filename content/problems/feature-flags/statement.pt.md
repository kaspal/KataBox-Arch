# Feature flags

## O produto

Você opera um serviço de feature flags. Os serviços de outras equipes perguntam a ele, muitas vezes para cada página que servem, se um flag está ligado: mostrar o novo checkout, ativar a busca beta, esconder um botão quebrado. Cada resposta precisa ser rápida, porque quem chama espera por ela. De vez em quando alguém muda um flag e espera que a mudança chegue a todos os serviços em segundos, não em minutos. E se o banco de dados por trás dos flags tiver um mau momento, os serviços que perguntam não podem começar a falhar junto.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 60.000 requisições/s |
| Leituras | 99,9% das requisições |
| Latência p95 | 30 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 2.200 por mês |
| Leituras desatualizadas | 5% ou menos |

Uma leitura é desatualizada quando devolve um valor mais antigo que a última mudança do flag.

## O tráfego

- **Avaliar um flag** (99,9%). A requisição pode passar por um componente de borda, como um Load Balancer, e depois chega a um App Server, a Flags API. O App Server pode consultar primeiro um Cache e, se não, lê o armazenamento de dados. Há 20.000 flags de cerca de 1 KB cada, e a popularidade deles segue uma curva Zipf 1,1: um pequeno conjunto de flags recebe a maior parte das leituras.
- **Mudar um flag** (0,1%). O App Server grava o novo valor no banco de dados primário. As mudanças se espalham por igual entre os 20.000 flags.

O App Server mantém seu slot ocupado enquanto chama o Cache e o banco de dados, então um banco de dados lento segura os slots por mais tempo.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **Uma tempestade de mudanças** e **O banco de dados de configuração cai por 20 s**. Seu design precisa passar nos três.
