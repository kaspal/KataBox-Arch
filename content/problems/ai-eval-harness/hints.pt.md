## 1

Conte os tokens da suíte completa em um minuto e compare com a conta. Depois pergunte quem está esperando: o engenheiro por trás de um teste de fumaça, ou ninguém? O que acontece com os testes de fumaça quando a suíte esvazia a conta à noite?

## 2

Dê a cada tipo de avaliação o seu próprio cartão de modelo: os testes de fumaça em um cartão em tempo real, a suíte em um cartão em modo lote, que ignora os limites por minuto e custa metade. Depois dimensione o caminho da suíte para o prazo: casos por segundo × segundos por caso é quantos slots de Worker ficam ocupados, e uma noite lenta do provedor acrescenta 2 segundos a cada chamada. Faça o mesmo com o data warehouse: escritas por segundo × 0,3 s é quantos slots dele ficam ocupados.

## 3

Runners de CI (Timeout 30.000 ms) → App Server Go → Claude API (tempo real). Scheduler Airflow → Queue Amazon SQS, com uma Dead-Letter Queue → Workers Celery, 6 instâncias com uma Concorrência por instância de 64 → Claude API com "Modo da API" definido como "Lote (mais barato, mais lento)". Tanto o App Server quanto os Workers gravam em um Data Warehouse ClickHouse com 4 instâncias.
