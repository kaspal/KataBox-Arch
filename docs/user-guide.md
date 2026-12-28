# KataBox Arch user guide

KataBox Arch is a desktop app for practising system design. You place real-product components (PostgreSQL, Redis, Kafka, NGINX and many more) on a free-form canvas, wire them together, and run a traffic simulation that animates every request. When you work on a problem, the app grades your design against the problem's targets.

Everything runs on your computer, offline. This guide describes the 1.0 look and uses the English names of buttons and tabs. It is also available in [Spanish](user-guide.es.md) and [Brazilian Portuguese](user-guide.pt-BR.md).

## Getting started

1. **Open the app.** You land on **Home**, with a small system at work. The first time, Home offers a tour: **Start the tour** plays "Hello, Traffic", a short sample that shows the canvas, a live run and the numbers in about a minute and a half. **Not now** hides the offer; the tour stays in **Samples**.
2. **Read a first lesson.** Open **Learn** in the left rail and press **Start the lesson**. Go on with the button that names the next step, or with the arrow keys, and watch the picture change. Some steps ask a question first. **Open in the Sandbox** gives you the design of the lesson, so you can change it and run it yourself.
3. **Solve your first problem.** Open **Problems**, pick **#1 URL Shortener** (Easy) and press **Start**. The canvas opens with the **Brief** tab on the right. Read the targets, then build a first design: drag a **Client**, a **Load Balancer**, an **App Server** and a **SQL Database** from the **Library** onto the canvas and connect them in that order.
4. **Run it.** Pick a test in the test picker and press **Run**. Watch the requests travel: orange balls go out, blue rings come back, red crosses failed. The **Metrics** tab has the numbers.
5. **Submit it.** Press **Submit**. The **Results** show every test, including the hidden ones, and a score out of 100. Press a test to watch it again on your design: a failed one starts just before it went wrong. **What to try** has a hint. Fix the design and submit again.

## Finding your way around

The rail on the left has the main pages: **Home**, **Learn**, **Problems**, **Sandbox**, **Guide**, **Samples** and **Progress**, with **Search** and **Settings** at the bottom.

**Every picture is a real system.** Wherever the app shows a design, it is the same living picture: solid parts, wires, and small balls that travel the way requests travel. You can look at it from the side (**Iso**) or from above (**2D**). See [How to read the picture](#how-to-read-the-picture).

**Learn** gathers everything that teaches: the lesson to continue with, what is waiting **Today** (the daily kata, reviews, solved problems that are due again, the next step of the path you follow), **Put it to work** (practice, Grow a system, the story, Find the flaw, Outage replays, Game days, Estimation drills), the **Lessons** in 13 modules, the **Learning paths**, the decision guides, and **Look it up** (the Guide, Parts at work, Patterns, the Numbers cheat sheet and the Glossary).

Some pages open from others:

- **Parts at work**, **Patterns**, the **Numbers cheat sheet** and the **Glossary**: at the top of the Guide, and in Learn.
- **Which one do I need?** (decision guides): on the Guide page.
- **Review**, **Learning paths**, **Estimation drills**, **Find the flaw**, **Outage replays**, **Game days**, the **Story** and the **Daily kata**: in Learn.
- **Classroom** and **Import pack…**: under **More** on the Problems page.
- **Interview mode**: **Practise as an interview** beside a problem on the Problems page, or in its Brief (see Interview mode).
- **Badges**: the **Badges** tab of the Progress page.

**Search and commands.** Press **Ctrl+K** anywhere, or **Search** in the rail. Type part of a name to jump to a page, create, open or save a design, open a recent file, open a lesson, a practice task, a Guide entry or a pattern, add a component to the canvas, or change the theme or language. Matching ignores accents and punctuation.

## Home

Home has, from top to bottom:

- **A system at work.** **Normal traffic**, **A server dies** and **Autoscaled** change what happens to it. **New design** starts a blank design, **Watch a run** plays the first sample, and **Open…** opens a `.kbarch` file. **Search anything** is the same search as Ctrl+K.
- **What to do next**, beside it, when it applies:
  - **Your lesson**: the one you left open, at its step, or the next one.
  - **Due for review**: how many missed quiz questions are due today (see Review).
  - **Continue**: the last problem you worked on, with a picture of your design.
  - **Recommended next**: if you follow a learning path, its next unfinished step, with how far along you are ("2 of 9 done"). Otherwise, the next problem you haven't solved.
  - **Daily kata**: how much of today's kata is done (see Daily kata).
  - **Due for a re-solve**: solved problems that are due to be solved again (see After you solve it).
  - **Streak**: how many days in a row you have finished the daily kata, with a strip for the last seven days.
  - **Back of the envelope**: opens the **Estimation drills**, with how many you have done ("12 of 416 drills done").
- **Watch how it works**: up to five samples: the first-run tour until you have watched it, then samples you haven't watched yet, then the rest, in an order that changes once a day. **All samples** opens the full list.
- **Recent designs**: files you opened or saved. **Open** reopens one; **Forget** removes it from the list (the file itself is not touched). A file that was moved or deleted shows "File not found".

## Problems

**Problems** lists 170 built-in problems in three tracks. **Core** has 90 in six sets of 15: Set 1 (#1–#15, from URL Shortener to Online Judge), Set 2 (#16–#30, from Image Thumbnails to Order-Matching Exchange), Set 3 (#31–#45, from Weather API Proxy to Payment Fraud Scoring), Set 4, product features (#46–#60, from Link Previews to Newsletter to 50 Million Readers), Set 5, platforms and infrastructure (#61–#75, from Uptime Checker to Zero-Downtime Schema Migration) and Set 6, scale and resilience (#76–#90, from Read-Heavy Wiki to Core Banking Ledger Across Regions). **AI systems** and **Data engineering** have 40 each, in two sets of 20. Each row shows the number, the title, what the problem teaches, the difficulty, whether you solved it, your best score, and how many estimation drills you have done for it.

**Press a problem to see it** on the right: a picture of your design (or, before you start, of a first draft that is not good enough yet), what it asks, its targets and its topics. **Start** (later **Keep going** or **Open it again**) opens it, and so do Enter and a double click. On a narrow window the picture hides and a click opens the problem.

To narrow the list:

- The search box matches titles, what they teach and their topics, in English and Spanish.
- The difficulty buttons: **All**, **Easy**, **Medium**, **Hard**.
- **Topics** opens the list of topics (for example `#caching`), grouped under eight families: Scale, Data, Async, Reliability, Real-time, Latency, Cost, and Security & abuse. Search it and tick as many as you like: a problem with any of them is shown. The topics you pick appear as chips next to the filters; click a chip to remove it.
- **Source** (**All**, **Built-in**, **Packs**) appears once you have installed a problem pack. Problems from a pack carry a badge: "From the pack <name>".

At the top of the page:

- **Continue: <title>** reopens the problem you worked on last.
- **Surprise me** opens a problem you haven't solved yet.
- **Write your own** opens your own problems (see Writing your own problems).
- **More** has **Classroom** and **Import pack…** (see Problem packs).

**Cost challenges.** Some problems have a second goal, "same SLO, half the cost" (or another share): pass every test
within a lower monthly budget than the reference. The challenge opens once you have solved the problem; the
**Cost challenge** filter lists the problems that have one, and **Submit as the cost challenge** judges your design
against it. Each challenge is proven by a design that meets it, and only targets of 80% of the reference's cost or
less are offered.

**Outage replays** (in Learn and in the Incident response path) are 20 well-known kinds of incident, told
plainly: watch the design as it was fail, then **Fix it** so it passes the incident, a normal day and the aftershock.
Each replay is a composite of a common failure, not a record of one company's outage.

## Solving a problem

A problem opens in the same layout as the Sandbox, with a **Brief** tab in the side panel. Your design is saved automatically as a draft while you work, so you can leave and come back. You don't need to save a file unless you want one.

### The brief

The **Brief** tab holds everything the problem tells you:

- **The statement**: what you are building and what matters.
- **Targets**: **Peak traffic**, **p95 latency**, **p99 latency** (only on problems that set one), **Availability** and **Budget** per month. The **Numbers cheat sheet** link sits next to them.
- **Estimate first**: the problem's back-of-the-envelope drills, folded until you open it, with a count such as "1 of 2 estimated". These never affect your score.
- **Practise it as an interview**: starts Interview mode on this problem (built-in problems only; see Interview mode).
- **Traffic**: the kinds of request and their share of the load.
- **External providers**, on problems that call one (for example a payment provider): its median and p99 latency and its rate limit.
- **Tests**: every test by name and length. Some are marked **hidden**: you see their names, but not their traffic or failures, until you solve the problem.
- **Related in KataBox**: KataBox Learn topics and problems that practise the algorithms behind this one. KataBox is a separate app. Click a title to open that page in KataBox, if it is installed (on Windows). If it isn't, the box says "KataBox isn't installed, so this can't open." On other systems it says "Opening KataBox isn't supported on this system yet."
- **Hints**: three per problem, unlocked one at a time with **Show hint 1**, **Show hint 2** and **Show hint 3**. Each one gives away a little more.
- **Editorial**: the worked solution. It appears once you have solved the problem.

### Run and Submit

**Run** plays one test live on the canvas. Choose it in the test picker next to Run. The picker lists the visible tests; hidden ones only appear there when you replay them from the Results.

**Submit** judges the design on every test, hidden ones included. While it works, the button says **Judging…**. Then the **Results** open beside your design:

- How many tests passed, such as "3 of 4 tests passed", and what the design costs a month.
- **Tests**: every test with a tick or a cross and its number. **Press one to watch it** on your own design, hidden ones included. A failed test starts about two seconds before the moment it went wrong, with the part that gave way selected. Each failed test says what it broke and by how much ("p95 1.2 s, over the 300 ms limit"). The one you are watching also says which part gave way and when ("PostgreSQL saturated from 34 s."), has **Show the moment** to see it again, and **All its numbers**.
- **What to try**, when a test failed: your latest hint, or the next one to unlock.
- **Score**, split into **Correctness**, **Cost** (yours against the reference's) and **Latency headroom**, plus your best score on this problem.
- **Compared with your previous run**, from your second Submit of the same problem: each test's verdict in the **Previous run** and **This run**, **What changed** in the design (parts added, removed or changed), and **Where the cost moved (per month)**, a waterfall from the old monthly cost to the new one. The previous run is kept in memory only, for as long as the app stays open.
- Once the problem is solved, **Compare with reference** is here too.

**Back to the design** closes the Results; the **Results** button brings them back until you change the design. The first time you pass every test, they say "Solved! The editorial is now in the Brief tab."

### What would a reviewer ask?

After Submit, the results have two tabs. **Tests** is what it always was. **Questions** shows what a reviewer would ask about your design. A question never changes your score, your badges or your attempts.

- **About your design.** The app switches your parts off, one at a time and for a while, in a run of its own in the background. When requests fail, work stays undone or messages get lost, there is a question: "You have one database. What happens when it dies?" Press it and the canvas plays exactly that run on your design, with the measured numbers.
- **Your answer.** **Add a second one** selects the part so you can change it. **My hosting does this**, **I accept the risk** and **I forgot** are answers too; the app remembers them for this design, and you can take them back.
- **About the problem.** Two or three questions that no test asks: two orders for the last seat, a deleted post, a night with two half past twos. Think first, then press **Show the answer**. Numbers in an answer come from the brief and the reference design.
- **Before you solve it** you see the questions, but not the answers, the numbers or the marks on the canvas.
- There are no questions in interviews, assigned work, drills, replays and the story.

### Strict mode

Once a problem is solved, the results can offer **Strict mode**. Every part is lost once, each in its own run: a single one dies, and a part with several copies loses one of them. Your design has to survive every loss, pass the ordinary tests and stay within the budget. The list shows how each part did, and which parts were skipped and why. If it survives everything, you earn the **Strict mode** badge. Your score stays the same either way. Problems where no such design is known within the budget don't offer it.

### After you solve it

The Brief gains a **Compare** section:

- **Compare with reference** opens your design next to the reference design. **Side by side** shows them in two panes that zoom and pan together; **Overlay** draws the reference faintly behind yours.
- **Cost vs latency** plots every run you submitted (cost per month against p95) with the reference and naive designs, the budget and the p95 target as lines, and your best run marked. Lower left is better: cheaper and faster. Progress › History has the same chart for any problem.
- **What if…** lists the problem's twists. Each changes the problem one way (ten times the traffic, a lost Region, half the budget, an EU data rule, a provider outage, a sharper test) and opens with your own accepted design on the canvas. A twist is a problem of its own: it has its tests, its score and its badges.

### Interview mode

Interview mode turns a problem into a timed mock interview. It has no AI: the score comes from the same judge as Submit and a fixed rubric, so the same design and the same questions always get the same score. With AI review set up, you can also choose an [AI interviewer](#ai-interviewer).

1. **Start it.** Press **Practise as an interview** beside the problem on the Problems page, or **Practise it as an interview** in its Brief. The page "Interview: <title>" opens with a 45-minute clock in the corner.
2. **Ask about the requirements.** Under **1. Ask about the requirements** you see eleven questions you could ask an interviewer, such as "How much traffic at peak?" or "What colours should the app use?". **Ask** reveals the answer, taken from the brief. Questions that shape the design earn points; the others cost a little, as time spent on them would in a real interview.
3. **Design and run.** **Start designing** takes you to the problem's canvas. An **Interview mode** bar at the top shows the clock and **Finish and score**. Build and run the design as usual. **Quit** ends the interview without a score.
4. **Read the debrief.** **Finish and score** judges the design on every test, hidden ones included, and opens the **Debrief**: a **Score** out of 100 and a line per point, each marked **Good** or **To work on** (questions not asked, questions beside the point, failed tests, cost against the budget, missing key pieces, and the time used). **Try again** starts a new interview of the same problem; **Back to the problem** leaves.

The rubric:

| Part | Points | How it is earned |
| --- | --- | --- |
| Requirements covered | 25 | In proportion to the questions that shape the design that you asked, minus 3 for each off-topic question (never below 0). |
| SLOs met (tests passed) | 35 | In proportion to the tests passed. |
| Cost against the budget | 20 | All 20 within the budget, 10 up to 1.5 times the budget, none beyond. |
| Key pieces present | 20 | In proportion to the reference design's key components that your design uses. |

The clock keeps running past 45 minutes and turns red; the debrief reports the time used, but time doesn't change the score. An interview isn't recorded as a submission, so it never changes your best score or whether the problem is solved. Each problem you finish an interview on counts toward the Interviews badge.

### Solving it again

A problem you solve comes back for a re-solve 3 days later, then after a week, three weeks, two months and half a year. Home's **Due for a re-solve** card and Progress › Overview's **Re-solves** list what is due, how late it is and what comes back next. Each due problem offers **From scratch** (a fresh canvas) and **Twist: …** (one of its twists, starting from your own design). An Accepted submission on or after the due day, on the problem or any of its twists, counts; an earlier one is practice and doesn't move the schedule. After the fifth re-solve the problem retires.

## How grading works

The judge is deterministic: the same design always gets the same verdict and score, on every machine. Each test runs with its own fixed seed, so a run never gets lucky or unlucky.

Before any test runs, the design is checked: the wiring rules, a path for every kind of request, and any component the problem requires. If something is missing, the whole result is **Invalid design**, with the reasons listed, and the score is 0.

Each test then gets one verdict. The first that applies wins:

1. **Invalid design**: the design breaks a rule.
2. **Dropped requests**: too many requests failed, or messages were lost.
3. **SLO breach**: p95 latency over the target, availability under the target, or too many stale reads.
4. **Over budget**: the monthly cost (measured on the first test) is over the budget.
5. **Accepted**: everything held.

The problem is solved when every test is **Accepted**.

The score is out of 100:

| Part | Points | How it is earned |
| --- | --- | --- |
| Correctness | 70 | In proportion to the tests accepted: 3 of 4 gives 52. |
| Cost | 20 | Full marks if you cost no more than the reference; less the more you spend over it. Scaled by the share of tests accepted. |
| Latency headroom | 10 | How far under the p95 target your accepted tests stay. Half the target or less earns all 10. |

A design that passes nothing earns no cost or latency points, so a cheap broken design doesn't score.

**Hidden tests** model the things that go wrong in production: a spike, a node that dies, a hot key. The Results show their names, verdicts and metrics, never their traffic or failure schedule.

## The Sandbox

The **Sandbox** is a free canvas with no problem attached. It has three areas: the **Library** on the left, the canvas in the middle, and the side panel on the right with the **Inspect** and **Metrics** tabs (and **Brief** when you are solving a problem).

### Adding components

The **Library** groups parts into **Clients & Edge**, **Compute**, **Data**, **Async** and **Ops**, followed by **Zones & notes**. The buttons at the top show one group at a time, and **Find a part** filters the list. **«** folds the Library into a narrow strip of icons, and **»** opens it again.

- Drag a part onto the canvas, or click it (or focus it and press **Enter**) to add it in the middle of the view.
- If a component comes in several products, a picker asks "Which Cache?" (for example **Redis** or **Memcached**). You can change the product later in the inspector.
- Each item has an **About** button with a short description, its flavours, what to watch for, and **Open in Guide**.
- An empty canvas says **Start from something** and offers three small starter designs: **Client + server**, **Web app + DB** and **Queue + workers**. Each one is added to the canvas and edited like any other.
- This works in 2D and in Iso.

### Wiring

Point at a part and drag from the dot at its edge to another part to connect them. The app checks the wiring rules as you drag and explains a refusal, for example:

- "A client can't reach a data store directly. Put a service in between."
- "Messages leave a queue or stream only through a consumer service."
- "Data stores answer queries; they don't start calls."

When two cards can be joined in more than one way, a **Connect with** picker asks for the protocol: **HTTP**, **gRPC**, **WebSocket**, **Query**, **Publish**, **Consume** or **Replicate**.

From the keyboard: select one card and press **C**. Pick a target with the arrow keys or **Tab**, then press **Enter**. **Esc** cancels.

### The inspector

Select a part, a connection or a zone to edit it in the **Inspect** tab. For a part you can change the **Label**, the **Product**, how many **Copies** there are, and its **Properties**: service time, read replicas, TTL, memory and so on, depending on the kind.

Some properties carry a tag:

- **cited**: a calibrated default taken from a cited source.
- **ballpark**: a calibrated default, a conservative figure whose source is still being confirmed.

Untagged values are design choices for you to set. A property you have changed shows a reset button that puts it back to its default. **Read more** opens the part's Guide entry, and **Remove** takes the part out of the design.

With nothing selected, the inspector shows the **Design name** and counts of components, connections, zones and notes.

### Zones and notes

- **Region** and **Availability zone** frames group cards. Cards inside a zone move with it, and an availability zone can sit inside a region.
- **Autoscaling** (in the Compute group) adds an **Autoscaling group** frame. Compute cards inside it scale between the **Minimum instances** and **Maximum instances**, adding instances when utilisation stays above the **Target utilisation**. Set the **Scaling policy** in the inspector.
- **Sticky note**: double-click it to write.

### Editing

- **Undo** (Ctrl+Z) and **Redo** (Ctrl+Y or Ctrl+Shift+Z) are in the toolbar.
- **Delete** or **Backspace** removes the selection.
- **Snap to grid** snaps cards to an 8 px grid. Hold **Alt** while dragging to place a card freely. You can also set snapping in Settings.
- The zoom buttons and **Fit the design** sit in the corner of the canvas. In 2D there is also a minimap.
- **New design**, **Open design**, **Import docker-compose…**, **Save as…** and **Snap to grid** are in the **⋯** menu of the toolbar. **Undo**, **Redo**, **Save** and **Export** have their own buttons.

### Iso and 2D

The **Iso** and **2D** buttons on the canvas turn the picture. It is the same design, and you can edit it in both:

- **2D** shows it from above, with the minimap. Selecting several parts by dragging a box, resizing zones and writing notes are done here.
- **Iso** shows it from the side. You can add, move, connect and remove parts here too. Drag the floor to move the view, and use the mouse wheel to zoom.

**Systems open in** (Settings › Appearance) chooses the view a design opens in: **2D**, **Iso** or **The last one used**.

### How to read the picture

- **An orange ball** is a request. **A blue ring** is its answer. **A red cross** is a request that failed. **A green capsule** is a message: nobody waits for it. **A violet square** is a copy of data. The legend under the picture names the ones in this design.
- **The bar under a part** says how busy it is. From 85% on, requests start to wait, and the part turns red when it is overloaded.
- **A grey, dark part marked "down"** is dead: nothing goes through it.
- **A stack** is several copies of the same part. From five on, a number says how many.
- Work waiting in a queue stands in line on it.

While no run is on, a few balls show which way requests go. Only a run, or the check below, shows load.

### Check while you edit

In the Sandbox and in problems, the app tries a normal day about a second after each change and shows how busy each part is. It says **what breaks first** under the canvas, for example "If SQL Database dies, nothing takes over", and may offer a fix, such as **Add a replica**. **Undo** takes the fix back, and the cross hides the tip.

It says nothing in an interview, in a cost challenge you have not passed yet, or in a class assignment, where a tip would give something away. **Check while you edit** in Settings › Canvas turns it off.

## Live runs

A live run animates every request through your design, in simulated time.

**Starting a run.** In the Sandbox, choose the **Traffic** preset (**Normal traffic**, **Spike ×4** or **Kill a node at 20 s**) and press **Run**. On a problem, choose a test instead. When it ends, **Run again** starts it once more. A Sandbox run lasts 60 seconds unless you change **Run length** in Settings › Simulation; problem tests keep their own length.

**The panel under the canvas** says in one line how the run is going ("PostgreSQL is close to its limit"), draws the latency second by second with the problem's limit, and has **Pause** and **Resume**, the simulated clock ("12.0 s of 60 s"), a scrubber, and the **Speed** (0.25× to 8×). Marks on the scrubber show failures, with a tooltip such as "A part dies at 20 s". Dragging the scrubber jumps to that moment and pauses there; because the run is deterministic, you see exactly what happened.

**What if.** While a run is on, the buttons over the canvas break it on purpose. They act on the part you select, or on one the app picks:

- **(part) dies**
- **(part) slows down**: 200 ms more for each request, for 10 s
- **(part) is emptied**, for a Cache or a CDN
- **Three times the traffic**, for 10 s

**Stop** ends the run. If you edit the design during a run, the app starts a fresh run of the edited design with the same seed and traffic.

**The Metrics tab** shows the **Goals** (each number against the problem's target), what is true **Right now** (**Slowest 1 in 20**, which is the p95 latency, **Failed requests**, **Requests a second** and **Cost a month**), **What is happening** in words, and the **Busiest parts**. Some designs also show **p99 latency**, **Availability**, **Stale reads** or **Retries**. On heavy traffic, the simulator follows only a share of the requests and scales the counts back up; the tab says so when it does.

**Find breaking point** pushes the traffic up in 20-second runs until the design breaks, meaning p95 above 200 ms or more than 1% errors. It reports how much it holds ("Holds about 9,600 req/s (2.4× the clients' traffic)") and which card gives way first. If you change the design afterwards, run it again.

**Sequence view.** **Sequence** (in the run controls, and in a sample's step that plays a run) shows the way one request takes through the design: the parts side by side, the request going out in orange, the answer coming back as blue dots, messages in green, and a thick bar for the time each part needed. It replays the run you have chosen (the Sandbox's traffic, or a problem's test) and shows the first request of each type that succeeded, with mean times over the whole run. Pick a **Request type** when there are several. The same steps are listed in words.

## Files and export

Designs are saved as `.kbarch` files. The file actions are in the toolbar (or its **⋯** menu), in the command palette and on the keyboard:

- **New design** (Ctrl+N), **Open design** (Ctrl+O), **Save** (Ctrl+S), **Save as…** (Ctrl+Shift+S).
- The file name sits under the design name; a dot marks unsaved changes.
- If you close the window or open another design with unsaved changes, the app asks **Save your changes?** with **Save**, **Don't save** and **Cancel**.

**Import docker-compose…** (toolbar or command palette) turns a `docker-compose.yml` into a new, unsaved design:

- Services become cards by their image: PostgreSQL, MySQL/MariaDB, Redis/Valkey, Memcached, NGINX, HAProxy, Kafka/Redpanda, RabbitMQ, Elasticsearch, OpenSearch, MongoDB and Cassandra/Scylla. Anything else becomes an App Server, and the summary says which ones were guessed.
- `deploy.replicas` sets the card's instances (at most 64; a larger number is clamped and listed).
- `depends_on` and `links` become connections, with a protocol the wiring rules allow. A dependency the rules don't allow, or one on a service that isn't in the file, is listed instead of drawn.
- Files over 1 MB, with more than 200 services, or with YAML built to blow up (too many aliases or levels) are refused.

The **Export** menu in the toolbar turns the design into:

- **Design document (Markdown)…** and **Design document (PDF)…**: the design as a document to keep or share: the 2D and isometric diagrams, the requirements and targets, what it measured on each test (with the cost vs latency chart), what each card costs, the trade-offs and the open risks (failed tests, cards over 80% busy, single points of failure). Markdown saves the pictures as SVG files next to the document.
- **Copy as Mermaid** and **Save as Mermaid…**: a Mermaid diagram you can paste into Markdown documents.
- **Copy share link**: a link that holds the whole design (see below).
- **Save as PNG image…**: the design as you see it, in the view and theme on screen. **Save as SVG image…**: a line drawing of it that stays sharp at any size.
- **Save animation (WebM)…**: a video of the run, with moving requests, each card's load and a line with the time,
  p95, throughput and errors. Pick a start and a length (up to 60 s); it records in real time, so keep the window open.
  It uses the view on screen and shows the Sandbox's traffic, or the problem test Run is playing.
- In **Results**, a failed test you are watching has **Export replay**: the same video of the part it plays, hidden
  tests included (nothing before Replay's start is ever shown).

**Share links and the web viewer.** **Copy share link** puts a link on the clipboard. The design travels compressed inside the link itself, after the `#`, so it is never uploaded anywhere. A design too large for a link is refused with "This design is too big for a link. Share the .kbarch file instead." The link opens in the KataBox Arch web viewer, a read-only page that shows the design in 2D or Iso and plays it with the Sandbox's traffic presets, using the same simulator in the browser. It also has **Download .kbarch** and a gallery of the samples' designs. The viewer opens designs of up to 150 cards. Links work once the viewer site is published; until then they lead nowhere, and sharing the `.kbarch` file is the way to pass a design on.

**Editing in the web viewer.** The viewer's **Edit** view has the library, the canvas and the inspector, as in the Sandbox, with Undo and Redo. Nothing is saved: the edited design lives in the page until you **Copy share link** (a new link, also shown in the address bar) or **Download .kbarch**. Run plays the edited design.

**Drop to open.** Drop a `.kbarch` file anywhere on the window to open it. It opens as an unsaved design (Save asks where), and asks first if the current design has unsaved changes. Other files are refused.

**Links that open the app.** `katabox-arch://problem/url-shortener` opens that problem, and `katabox-arch://lesson/hello-traffic` that sample, from a browser, a document or a chat. The installers register these links for your Windows user and remove them on uninstall. If the app is already open, the link opens there. Any other link is ignored.

## Learning: the Guide, patterns and glossary

### The Component Guide

**Guide** has an entry for each of the 42 component kinds, with a count of how many you have read. **Start with these six** shows the pieces almost every design uses, in one system. Search with words such as "cache", "fan-out" or "replication". **Parts at work** shows how twelve parts behave: a load balancer that walks around a dead server, a queue whose line grows, and so on.

An entry covers **What it does**, **Use it when**, **Skip it when**, **In the simulator** (the simulator's own figures for each product; with more than three products, one row per figure, and a figure every product shares is shown once), **What isn't simulated**, **Common pitfalls**, **Trade-offs**, **The products compared** (a ✓ or ✕ marks plain yes-or-no rows), **Practice it** (problems that use it, with their pieces), **Works with**, an **Interview tip** and **Sources**. **Mark as read** records the entry as read.

Every entry opens with a **concept card**: a short played lesson about that part, right at the top of the page. The buttons over the picture are its steps, and **Try it yourself** copies the step's design into the Sandbox. **What you can set** and **Which product?** follow, one product at a time or **Side by side**.

Each entry ends with a **Quick check** of three questions. A missed question comes back for review (see Review).

**Lessons about it** lists the lessons that use the part.

**Related in KataBox**, on entries, patterns and problems, lists KataBox topics and problems; click one to open it in KataBox (see The brief).

You can reach the Guide from the canvas too: **Open in Guide** in the Library's About panel, and **Read more** in the inspector.

**Print** (on the Guide, on each entry and pattern, and on each learning path) saves a paper copy: **Save as PDF…** (Windows) or **Save print-ready HTML…** (everywhere; open it in a browser to print it). The whole Guide prints one entry per page, then the glossary; a pattern includes its template's picture; a path lists what it covers, with its Guide entries and patterns. If a PDF can't be made, the app offers the HTML instead.

### Patterns

**Patterns** are proven shapes for common problems: Backpressure, Cache-aside, Circuit breaker, CQRS, Fan-out, Transactional outbox, Rate limiting, Read replicas, Saga and Sharding. Each explains **The problem** and **How it works**, shows **The template**, and ends with a quick check. **Insert into the Sandbox** adds the template's cards to the design you are editing, in the middle of the view; one undo removes them.

### Decision guides

Under **Which one do I need?** on the Guide page you'll find twelve short question flows: Cache or CDN?, Load balancer or API gateway?, Monolith or services?, Polling or an open connection?, Push or pull fan-out?, Queue, stream or pub/sub?, Replicas or shards?, Servers or functions?, SQL or NoSQL?, Strong or eventual consistency?, Sync or async?, and Your own model or a hosted one? Answer one question at a time and the guide ends at the component to **Reach for**, with a link to its Guide entry and the **Problems that use it**. **Start again** resets it.

### Glossary

The **Glossary** defines the terms the app uses, such as p95, and you can search it. In statements, hints, editorials, Guide entries, patterns and sample captions, the first use of each glossary term is underlined with dots: hover over it (or focus it with the keyboard) to see the definition, or click it to open the Glossary at that term.

## Lessons

**Learn › Lessons** holds 80 short lessons in 13 modules, from one request to a system in three regions. Open a module to see its lessons as cards, each with a small living picture and how far you got. Read them in any order.

- **The picture changes with every step.** Press the button that names the next step, or use the **Left** and **Right** arrow keys. **Space** pauses the picture. Point at a part to see its name, and press it to read what it is and open it in the Guide. **Iso** and **2D** switch the view.
- **Some steps ask first.** Choose an answer (or press **1**, **2** or **3**), and the explanation follows.
- **The numbers** at the top were measured by the simulator. **Open in the Sandbox** opens the design behind them, with its traffic, as a new unsaved design.
- **Cheat sheet** has the whole lesson on one page: each step in a line, the numbers, and what it is good for. **Quiz** asks a few questions. One you miss comes back tomorrow in **Review**.
- **The picture in words** says in text what the picture shows.

A lesson remembers its step. Lessons and practice never change a score, a streak or what counts as solved.

### Practice that goes with the lessons

- **Fix the incident:** a system is in trouble. Try a change and the picture shows what it does, also when it doesn't help.
- **Find the weak point:** all looks healthy and one part is not. Point at it in the picture, then choose what to change.
- **Finish the design:** one place is empty. Choose the part that belongs there.
- **Quick check:** eight questions about one module, in a new order each time.

### Grow a system

Sixteen whole systems, such as a link shortener, a chat and a hotel booking site, at five sizes. Drag the slider, or press the button, and parts are added, move or leave. The text says why, and what can wait. **Open in the Sandbox** gives you the design of that size.

## Practice: samples, drills and paths

### Samples

**Samples** holds 37 played walk-throughs: short played stories that build a design step by step. They cover caching, queues, hot keys, retries, failover, idempotent payments, rate limits, search, fan-out, model serving and more. "Hello, Traffic" is the first-run tour. Each card in the list shows the sample's first design, its number of steps and a summary, and a **Watched** mark once you have played it to the end.

To narrow the list, pick **All** or a learning path (each chip shows how many samples it holds), type in **Search samples…**, or tick **Not watched**. The filters are kept in the page's address, so going back to the page keeps them.

In a sample:

- Each step loads a design, focuses on the cards that matter and dims the rest, and may play live traffic. A caption explains the step; glossary terms in it are underlined (see Glossary).
- The cards at the top show the number the step is about, such as p95 latency, the error rate or the cost per month, with the value before the change and the target, and the busiest part ("Busiest: PostgreSQL").
- **Previous**, the next-step button (it names the next step; on the last step it says **The end**), the step dots and the **Left** and **Right** arrow keys move between steps. **Replay step** plays the current step again.
- The **Iso** and **2D** buttons switch the view.
- **Try it yourself** copies the current step's design into the Sandbox as "<title> (my copy)".
- **Check yourself**, next to the sample's title, opens the **Sample check**: two questions on the sample. The button stands out once you reach the last step. A missed question comes back for review (see Review).

A sample counts as done once you have played it to its last step. Done samples count in learning paths and toward the Samples badge.

### Numbers cheat sheet

Rough speeds and sizes for estimates: memory, storage and databases, network, servers, sizes, time and traffic. These are orders of magnitude, not benchmarks. Figures marked as the simulator's own are the ones the simulator uses, so your estimates and its runs agree.

### Numbers flashcards

Home shows a daily mini-deck of flashcards from the cheat sheet: "roughly how much is…?" with four answers. A card you miss comes back sooner, through the same review queue as the quizzes. Each card links to the estimation drills that use its figure.

### Daily kata

Each day brings one problem, one twist of another problem and one estimation drill, the same for everyone on the same day. Open **Daily kata** from Home or the command palette. A part is done by an Accepted submission that day (problem or twist) or an estimate within its band; when all three are done, the day counts for your **streak**.

**Start the clock** to time the whole kata (the target is 60 minutes). The clock keeps running while you solve and shows as a chip in the corner of every page; when the kata is done its time is kept, and the page shows your best. The clock lasts until you close the app.

### Estimation drills

Back-of-the-envelope practice for each problem. Open **Estimation drills** from the command palette or from Home's **Back of the envelope** card. Pick a **Problem** (or press **Random drill**) and work out the number.

- Type it in the answer box, or drag the slider next to it. The slider is on a log scale, from 0.1 to a million million, so each stretch of it is ten times the last; it fills the box with a round figure.
- Press **Check**. Anything within the drill's band counts as done. Otherwise the app tells you if you are too high or too low but the right order of magnitude, or more than ten times off.
- The result shows **The answer:**, how your estimate compares ("Your estimate was ×2.3 the answer." or "1/4"), and a bar from 1/100 to ×100 with **exact** in the middle that marks where your estimate landed.
- A worked solution shows one way to get there, one step at a time: **Next step (2 of 5)** shows the next one, **Show every step** shows them all.
- **Try again** clears the drill.
- **Timed: 90 s each** gives every drill a countdown. At zero the drill closes without an answer (none is recorded or shown); **Try again** starts a fresh clock.

The page counts the drills you have done, and so do Home and Progress. The same drills appear in each problem's **Estimate first** section. They never affect your score.

### Find the flaw

Thirteen designs that look fine and pass a normal day, but each has one flaw a test exposes. In ten of them you open the editor, run the design, find the flaw, fix it and submit until every test passes.

Three of them begin with **Which one?**: one part of the design can't be lost. Pick it in the picture or in the list, and the app switches it off and shows how much fails. When you have found it, repair it with the button or yourself in the editor. **Start again** forgets your picks.

Once you fix a drill, the explanation and the reference fix appear in the brief.

### Learning paths

**Learning paths** are eight ordered tracks: Foundations, Async systems, Data at scale, Reliability, Real-time, Incident response, AI systems and Data engineering. Each mixes samples, Guide entries, concept cards, patterns, problems, outage replays, estimation and Find the flaw drills, and quizzes. Progress comes from what you have already done anywhere in the app. Press **Follow this path** and Home and Learn show the path's next step.

## Story mode

**From 100 users to 100 million** grows one link shortener over eight chapters: a launch weekend, the first article, hot links, a million users, a lost Region, European customers, a viral week and a hundred million users. The **Story** page (in Learn) shows one chapter at a time with its system; **Drag to grow it** moves through the chapters. A chapter you have not reached shows a drawing of its size, marked as not a solution.

- A chapter opens when you solve the one before, and starts from your own design of it: what you built carries forward, weak spots included.
- A short sample comes before each chapter, and a game day after it.
- Each chapter tests its own change (more traffic, a lost Region, a new rule), with its own budget.

## Game days

A game day puts you on call. Pick a drill on the **Game days** page (in Learn), read the briefing and start the shift.

- Something fails at a moment you don't know. **The system you look after** shows it as it happens; the dashboard charts the error rate, p95 and requests as the clock runs, with each kind of part's busiest one; **Alerts** fire when a metric crosses its line.
- The **runbook** says what to look at and what each action does. **Mitigations** are the actions on offer: roll back, restart, fail over, switch to a fallback, add instances, shed traffic. Some don't help.
- Pause whenever you like, and run at 1× to 8×. An action takes effect from the second you take it.
- At the end you get a score out of 100 (time to act 25, time to recover 35, failed or turned-away requests 30, cost 10) and a timeline: when the incident started, the alerts, your actions and the recovery. Past plays replay exactly.

## Review

Every Guide entry and pattern ends with three quiz questions, every sample has a two-question check, and every lesson has its own questions. A question you answer right the first time never comes back. A question you miss enters a short review queue:

- It is due the next day.
- Each time you get it right in review, it comes back later: after 1, then 3, then 7, then 21 days. Right again after the 21-day gap, and it leaves the queue.
- If you get it wrong in review, it starts over and is due the next day.

When questions are due, Home and Learn show **Due for review**. Open it and work through the questions one by one with **Next question** and **Finish**. Questions with the most misses come first. On a day with nothing due, the page says "Nothing to review today".

## Progress

The **Progress** page has three tabs. The tab you pick is kept in the page's address.

**Overview**, for the built-in problems:

- **Your city**: every problem has a plot, and solving it puts up a building. Harder problems give taller buildings; orange ones are due again. Point at one to see its name, and press it to open the problem. **The same as a list** says it all in words.
- **Problem sets**: how many you have solved in each track, and at each difficulty.
- **Cost challenges**: a coin for each challenge you have passed, out of all of them; your streak; and how many estimation drills you have done ("12 of 416 estimations done").
- **Strongest and weakest tags**: the topics where you have solved the largest and smallest share of problems (only topics with at least three problems).

- **Lessons and practice**: how many lessons, tasks and growing systems you have finished. They don't put up buildings.

**Badges**: see below.

**History**: your most recent runs (each submission with its verdict, score and time), the lessons you have finished, the samples you have played to the end, and the problems you have interviewed for, newest first. Each links back to the problem, lesson, sample or interview.

The other pages keep their own counts too: the Guide and Patterns count the pages you have read, and Learning paths, Find the flaw and Outage replays count what you have done.

### Badges

Badges are worked out on this computer from your progress each time you open the page. Nothing is stored for them and nothing is sent anywhere. Each badge has three tiers: **First step**, **Halfway** and **All of it**. A badge you haven't earned yet shows how far along you are ("3 / 19"); earned badges come first.

| Badge | First step | Halfway | All of it |
| --- | --- | --- | --- |
| **Core track**, **AI systems track**, **Data engineering track** | 1 problem solved | half of the track | the whole track |
| **Cost challenges** | 1 challenge passed | half of them | all of them |
| **Outage replays** | 1 replay fixed | half of them | all of them |
| **Samples** | 1 sample played to the end | half of them | all of them |
| **Estimation** | 10 drills done | half of them | all of them |
| **Interviews** | 1 problem interviewed | 5 problems | 20 problems |
| **Strict mode** | 1 problem passed | half of them | all of them |

Problems from packs don't count toward badges.

## AI review (optional)

AI review is off until you turn it on. When it's on, an AI model gives an opinion on your design: what's weak and why, what to ask next, and how a request travels through it. It can also interview you. It uses a provider you choose, with your own key or a model on your computer, and it sends something only when you press a button. **It never changes a score**: grading stays with the deterministic judge, and every AI panel says so.

### Setting it up

Open **Settings › AI** and pick a **Provider**.

**Anthropic** (Claude models, billed per use):

1. Create an API key at console.anthropic.com. Anthropic API use is prepaid and billed by Anthropic, separately from any Claude subscription.
2. In Settings › AI choose **Anthropic**, then a **Model**: Sonnet 5.5 (balanced, the default), Haiku 5.5 (cheapest), Opus 5.5 (deepest), or a **Custom model id**.
3. Press **Set key**, paste the key and press **Save**. The key goes straight to your system keychain (Windows Credential Manager); the app never shows it again, never writes it to its database and never sends it anywhere but Anthropic.
4. Press **Test connection**. It lists the models your key can use, without spending tokens.

**A model on your computer** (free, nothing leaves your computer):

1. Install [Ollama](https://ollama.com) (or LM Studio) and download a model, for example `ollama pull llama3.1`. Keep it running.
2. In Settings › AI choose **OpenAI-compatible**, then the server **Ollama (this computer)**. The server URL fills in as `http://localhost:11434/v1`. No key is needed.
3. Press **Test connection** and pick a model from **Models on the server**.

**OpenAI-compatible** also works with LM Studio, OpenAI, or any server that speaks the same API (**Custom URL**). A server URL must use `https`, except on this computer (`localhost`). Smaller local models sometimes can't keep to the answer format; the panel then says so and suggests a stronger model.

Choose **Off** to turn AI review off again. Your key and your history stay until you remove them.

### Review my design

**Review my design** is in the toolbar of a problem and of the Sandbox, and in the Results dialog after a submit. On a problem it reviews your latest submission (until there is one it says **Submit the design first**); in the Sandbox, run the design first (**Run the design first**).

1. The first time, a **preview** shows exactly what will be sent (the request body), where it goes, the model, an estimate of the tokens and, for Anthropic, the most it can cost. **Send** sends it; **Cancel** sends nothing. **Don't show this preview again** skips it from then on, for every AI feature (Settings › AI › **Show the request preview again** brings it back).
2. While it waits you can **Cancel**.
3. The review has a summary, strengths, issues by severity, each with the cards it's about (click a chip to find the card on the canvas) and sometimes a link to the matching Guide pitfall, a four-area **AI opinion** (scalability, reliability, cost, simplicity, 1 to 5), trade-offs, and three questions an interviewer would ask next. Each question opens a short thread (up to six turns) where you can answer or ask back.

Because a problem's review reads the submission, it can name the tests you failed; hidden tests are sent by name and verdict only. In the Sandbox it opens beside the canvas and reads the Run panel's numbers. A review is saved: reopening it for the same design shows it again without a new request (**Review again** asks anew). After you change the design, the panel says the review is about an earlier version.

### Explain my design

**Explain** (next to Review) works without a run. It gives an overview, a walkthrough per request type that you step through with **Previous** and **Next** (each step marks its cards on the canvas), what happens at peak (marked **Estimate (no run yet)** or **From the last run**) and up to three things to look at. **Show in the sequence view** opens the sequence view on that request type with the step's hops marked.

### AI interviewer

With AI set up, **Practise it as an interview** asks how you want to practise: the **Classic interview** (described above, no AI) or the **AI interviewer**. **Random AI interview** picks a Set 1 or Set 2 problem for you.

1. The start card says how it works and what every answer sends. **Start the AI interview**, then **Begin**.
2. The interview happens on the problem's page. A bar shows the phases (Requirements 5 min, Estimates 5, Design 20, Deep dive 10, Wrap-up 5), the time left, the question count (up to 40), **Pause**, **Submit design** and **Leave**. The chat sits beside the canvas; when the interviewer points at a card, the card is marked.
3. Answer in the chat and build the design as you talk. **Pause** stops the clock (no message can be sent while paused); pauses are noted in the debrief.
4. When the interviewer is done, or time or questions run out, press **Submit design**. The judge scores it exactly like Submit, and the AI writes a debrief. The result shows **Judge (your score)** and **AI interviewer (opinion)** side by side: notes per phase, the four-area opinion, strengths and what to practise next, with links to Guide entries, lessons or problems.

Progress › History lists your AI interviews; an unfinished one is marked **In progress** and can be resumed.

### What it costs and what is sent

- **Sent, only when you press a button:** the problem brief, the design (cards, settings, connections, zones and notes; no positions, file names or file paths) and, when there is one, the last results. In an interview, also the conversation so far. Never your key in the body, your other problems, your history or anything about your computer.
- **To whom:** only the provider you chose in Settings › AI. With a model on your computer, nothing leaves it.
- **Cost:** with Anthropic, the preview shows the most a request can cost, and the panel shows the tokens and cost after. Settings › AI › **Tokens used so far** adds them up per model. A review is a few thousand tokens; an AI interview sends the design with every answer, so it costs more.
- **Your data:** reviews, threads and AI interviews are saved on your computer, travel in progress exports and backups, and **Clear AI history** deletes them (your key and the token counter stay). `.kbarch` files and share links never carry AI data.

## Settings

The list on the left opens one section at a time: **Appearance**, **Canvas**, **Simulation**, **AI**, **Language**, **Problem packs**, **Data** and **About**. **Search settings…** finds a setting in any section: while you type, only the sections and settings that match are shown.

**Appearance**

- **Theme**: **Paper** (light), **Ink** (dark), **Blueprint** (dark), or **System**, which uses Paper or Ink to match your system.
- **Contrast**: **Normal** or **High**. High contrast uses stronger text, borders and focus rings.
- **Motion**: **Full**, **Reduced** or **Off**. Full follows your system's reduce-motion setting. With the other two nothing moves: every picture stands still, and a run writes its requests a second on the connections.
- **Systems open in**: **2D**, **Iso** or **The last one used**.

**Canvas**

- **Snap to grid**: on or off.
- **Connection labels**: **Always**, **On hover** or **Never**.
- **Check while you edit**: see [Check while you edit](#check-while-you-edit). On or off.
- **Load on cards**: the bars and busy percentage, on or off.
- **Packet density**: **Few**, **Normal** or **Many** moving requests.

**Simulation**

- **Default traffic**: the traffic preset the Sandbox uses when it opens.
- **Run length**: **60 s**, **120 s** or **300 s**. This applies to Sandbox runs only; problem tests keep their own length.
- **Prices** (us-east-1 list prices) and **Same seed every run** are shown for information.

**Language**: **App language**: English, Español or Português (Brasil). In English and Spanish, all content is available. In Brazilian Portuguese, the app, the problems with their hints, editorials and twists, the game days, the story, the samples, the concept cards, the decision guides and the glossary are translated; the rest (the lessons and their practice, Guide entries, patterns, quizzes, drills, outage replays and learning paths) is shown in English for now.

**Problem packs**: the installed packs with **Uninstall**, **Import pack…**, and the checkbox **Recommend problems from packs on Home**.

**AI**: off by default. The provider (Anthropic or OpenAI-compatible), the model, the API key in your system keychain, **Test connection**, timeouts, the tokens used so far, **Show the request preview again** and **Clear AI history**; see [AI review](#ai-review-optional).

**Data**

- **Export progress…** saves your progress in one file (`.kbarch.json`): problem results and submissions, drafts, hints, lessons, quizzes and reviews, estimation drills, cost challenges and your settings. Recent files and installed packs stay on this computer.
- **Import progress…** reads such a file and shows what it holds and how many of its records you already have, before anything changes. **Import** merges it: for each record the newer one wins, and nothing you have done is lost (a solved problem stays solved, a best score only goes up). A file that isn't a valid KataBox Arch progress file, or is larger than 32 MB, is refused and nothing is imported.
- **Automatic backups**: **Choose folder…** picks a folder; then, when the app starts or closes and a backup is due (**Back up every** 1 to 30 days), it writes the same file as Export there, named `katabox-arch-backup-YYYYMMDD-HHMMSS.kbarch.json` (UTC). **Backups to keep** sets how many stay; older ones are deleted, and only files with exactly that name are ever deleted. The first backup also writes a README explaining this. **Back up now** writes one at once; **Turn off** stops backups (the files stay). If a backup fails, the section says why.

**About**: the version, the content (problems, lessons, samples and outage replays), the data folder, the licence and **Third-party notices**, the documentation and changelog addresses with **Copy** buttons, the keyboard shortcuts, **Copy diagnostics…** (shows exactly what it copies: versions and counts, no designs or paths), and the privacy statement.

## Writing your own problems

Press **Write your own** on the Problems page (or open **Your problems** from the command palette), name the problem and fill it in:

- **Brief:** the name, what it teaches, the difficulty, the brief, three hints and the editorial, in English and Spanish.
- **Numbers:** the peak requests per second, the p95 target, availability, the budget and the error limit.
- **Traffic:** request types with their share and route: a read (through a cache when the design has one), a write, queued work, a file download or a model call.
- **Tests:** normal traffic, a spike, a card that dies, a card that slows down, or a lost Region. Hidden tests are where the naive design should fail.
- **Designs:** the reference (it should pass) and the naive design (the obvious first try that should fail), taken from the canvas or a saved file.

**Verify** checks the problem the way the built-in ones are checked: the reference must pass every test on 20 seeds, the naive design must fail a hidden test on 20 seeds, and the half-cost search runs. It says what to fix in plain sentences. **Export** packs the problems you tick as a `.kbpack` that anyone can import (below).

## Classroom

The **Classroom** page has two tabs. Everything travels as files you send however you like; there is no server and no account.

- **Teacher:** write an assignment (a title, a note, a due date, problems or twists, and samples to watch first) and **Save assignment file…**. When hand-ins come back, **Import hand-ins…** (several at once). The app judges every handed-in design again, so the results table shows what each design earns; a hand-in whose claims don't match its designs is marked **Claims differ**.
- **Student:** **Import assignment…**, solve its problems as usual, then type your name and **Save hand-in…** to send it back. A problem from a pack you don't have says so; install the pack first.

## Problem packs

A problem pack is a set of extra problems someone shared as a `.kbpack` file: a teacher's set for a class, a team's interview practice, a community collection. A pack contains only text and designs, never code.

**Importing.** Press **Import pack…** on the Problems page or in Settings and choose the file. The app checks the pack before anything is installed ("Checking the pack…"); a large pack can take a few seconds. The checks:

- Every file is listed in the pack with a SHA-256 checksum, and every checksum must match. Unknown, missing or out-of-place files are refused.
- File names, sizes, file types and the number of entries are limited, so a pack can't write outside its own folder or fill your disk.
- Text containing scripts, embedded frames or similar markup is refused. Pack text never loads images or follows links.
- Every problem is loaded and validated like a built-in one, and judged: its reference design must pass every test, and its naive design must fail a hidden test.

If the pack passes, the preview **Install this pack?** shows its name, author, version, licence, number of problems and SHA-256, and what will happen (a new pack, an upgrade, or a reinstall). It also says "Unsigned pack, from <author> (as stated in the pack). Only install packs from people you trust." Packs are not signed; the author's name is whatever the pack says. If the person who shared it published the SHA-256, compare it with the one in the preview. Nothing is installed until you press **Install**.

**Versions.** A pack can only be replaced by a newer version. An older version, or the same version with different contents, is refused.

**Uninstalling.** In Settings, **Uninstall** removes the pack's problems from the catalogue. Your submissions stay in your history.

Problems from packs carry a badge and can be filtered with **Source**. Home only recommends them if you turn on **Recommend problems from packs on Home**.

## Privacy

KataBox Arch works offline. It sends no telemetry, ever; Settings › About says so too. Your designs, progress, badges and settings stay on your computer.

- **Copy share link** makes no network request: the design is inside the link, after the `#`, a part of a web address that browsers don't send to the server. Anyone you give the link to can see the design.
- **Related in KataBox** opens the KataBox app on your computer; it doesn't go online.
- A `katabox-arch://` link only opens a page of the app; it never edits, runs or sends anything.

AI review is off until you choose a provider in Settings › AI. Then the app connects to that provider only when you press **Review my design**, **Explain**, **Send** in the AI interviewer or **Test connection**; with a model on your computer, nothing leaves it. It never changes a score. [AI review](#ai-review-optional) lists exactly what is sent.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl+K | Open or close the command palette |
| Ctrl+N | New design |
| Ctrl+O | Open a design |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save as |
| Ctrl+Z | Undo (Sandbox and problems) |
| Ctrl+Y or Ctrl+Shift+Z | Redo (Sandbox and problems) |
| Delete or Backspace | Delete the selection on the canvas |
| C | Start connecting from the selected card |
| Arrow keys or Tab, then Enter | Pick the target of a connection, then connect |
| Esc | Cancel a connection or close a picker |
| Alt (while dragging) | Place a card freely, without snapping |
| Enter (on a Library item) | Add it to the canvas |
| Space (in a lesson) | Pause or play the picture |
| 1, 2, 3 (in a lesson or quiz) | Choose that answer |
| / (on an empty canvas) | Search the Library |
| Left and Right arrows | Previous and next step in a lesson, sample or concept card |

A **Skip to content** link appears when you press Tab at the top of a page. Settings › About lists the shortcuts too.

## Troubleshooting

**"This design was saved by a newer version of KataBox Arch."** The file comes from a later version of the app. Update KataBox Arch to open it. Older files open normally; the app upgrades them as it reads them.

**"This is not a valid KataBox Arch design file."** or **"The file is too large to open."** The file is damaged, isn't a `.kbarch` design, or is over the 8 MB limit.

**"The design breaks a rule (wiring, ids or values), so it was not saved."** Look for a connection the wiring rules don't allow or a property outside its range; the inspector shows the allowed range when you type a value.

**"No request can get through this design."** Connect a Client to a service, and check that every kind of request in the brief can reach the components it needs.

**"This design is too big for a link."** Share the `.kbarch` file instead.

**"KataBox isn't installed, so this can't open."** Related in KataBox opens pages in the KataBox app. Install KataBox to open them; the titles still tell you what to look up.

**A pack was not installed.** "This pack failed its safety and content checks" means one of the checks failed; the dialog lists why under **Why**. "This pack can't replace the installed one" means it is older than the one you have, or the same version with different contents. Ask the author for a corrected or newer pack.

**A recent design says "File not found".** It was moved or deleted. Use **Forget** to remove it from the list and **Open…** to find it again.

**Where your data lives.** Your progress, settings, recent files and installed packs are in the app data folder. On Windows that is `%APPDATA%\dev.katabox.arch`. Your `.kbarch` designs live wherever you saved them. Development builds of the app show a **DEV DATA** badge and keep their data in a separate folder ending in `-dev`, so they never touch your real profile.
