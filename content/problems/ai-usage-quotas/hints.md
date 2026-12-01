## 1

Twenty customers share one provider account. If one of them sends sixty times its usual traffic, whose calls get the provider's 429s? And when a usage record can't reach the warehouse, where does it wait?

## 2

Hold each customer to its plan before its calls reach the provider: a Rate Limiter keeps a bucket per API key, so one customer's loop empties only its own bucket. Make it count tokens, and turn 60,000 tokens a minute into tokens a second. Check that nineteen normal customers plus one at its quota stay under 1,000,000 tokens a minute. For the usage records, pick a broker that keeps a record until the warehouse takes it.

## 3

Customer apps (Timeout 30,000 ms) → LiteLLM API Gateway → Rate Limiter (Redis token bucket) with Count set to Tokens, a Limit of 1,000 tokens a second and a Burst of 15,000 tokens → Go App Server → Claude API. The App Server also publishes each usage record to an Apache Kafka Stream; a Celery Worker consumes it and writes to a ClickHouse Data Warehouse.
