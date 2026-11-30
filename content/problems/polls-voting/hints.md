## 1

Two separate things can go wrong here. A viewer's vote can be recorded twice, and a burst of votes can arrive faster than you can record them. Look at each on its own: which one does a bigger server fix, and which one does it not fix at all?

## 2

"Read whether they voted, then write the vote" leaves a gap between the two calls, and two copies of the same vote can both slip through it. A write that records the vote only if no vote exists yet for that viewer and poll closes the gap: the second copy is refused. For the burst, nobody needs their vote recorded within 50 ms: a queue lets the votes wait a few seconds and be recorded at a steady pace.

## 3

Have the Voting API (2 Go instances behind an AWS ALB) publish votes to a RabbitMQ queue, and give 10 Celery Workers (Service time 5 ms) the job of recording them in a DynamoDB table. On the table, turn on "Conditional writes (check and set in one step)" and give it 16 partitions, so it keeps up with the Workers while they drain the burst. The Voting API reads the totals from the same table.
