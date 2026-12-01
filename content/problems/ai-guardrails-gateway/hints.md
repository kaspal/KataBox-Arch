## 1

Count the App Server slots a message holds. On a normal day it waits about 0.1 s for the classifier and 1.7 s for the model. If the classifier stops answering, how long does each message hold its slot now, and how many messages arrive in that time? What happens to the users who only want to open a conversation?

## 2

The rule says an unchecked message is refused, so a slow classifier will cost you those messages whatever you do. What you can choose is how fast they are refused. Give the App Server's calls a time limit just above the slowest healthy call, and a circuit breaker that stops calling a dependency that keeps failing, so refused messages free their slots at once.

## 3

Keep the API gateway, 2 Go App Servers, a NVIDIA Triton Model Inference card with Model type Classifier, a Claude API card and a DynamoDB conversations table, all with their defaults. On the App Server set Call timeout to 3,000 ms (a long answer from the model takes about 2.3 s) and Circuit breaker at errors to 50%.
