# System Usability Scale (SUS) Questionnaire

Usability study form for KaamSetu (Paper Section VIII-E, Table XI), based on Brooke (1996) and interpreted using Bangor, Kortum & Miller (2009) adjective ratings.

An interactive offline browser form is also available at [questionnaire.html](questionnaire.html).

---

## Part 1: Task Checklist (Observer records completion without help)

**Participant Role:** `[ ] Customer` · `[ ] Provider`  
**Participant ID:** `___________`  
**Language used:** `[ ] English` · `[ ] Hindi`

### Customer Tasks
1. `[ ]` Book an electrician for the next day using a typed or spoken problem description (`classify` + search + slot booking).
2. `[ ]` Reschedule the booking to a different time slot.
3. `[ ]` Raise a warranty issue (after job completion).

### Provider Tasks
1. `[ ]` Set weekly working hours on the schedule screen.
2. `[ ]` Accept a pending booking request.
3. `[ ]` Send a quote for an inspection job.

---

## Part 2: SUS 10-Item Questionnaire

Rate each statement from **1 (Strongly disagree)** to **5 (Strongly agree)**:

| # | Statement | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | I think that I would like to use this system frequently. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 2 | I found the system unnecessarily complex. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 3 | I thought the system was easy to use. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 4 | I think that I would need the support of a technical person to be able to use this system. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 5 | I found the various functions in this system were well integrated. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 6 | I thought there was too much inconsistency in this system. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 7 | I would imagine that most people would learn to use this system very quickly. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 8 | I found the system very cumbersome to use. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 9 | I felt very confident using the system. | ( ) | ( ) | ( ) | ( ) | ( ) |
| 10 | I needed to learn a lot of things before I could get going with this system. | ( ) | ( ) | ( ) | ( ) | ( ) |

---

## Scoring & Running the Calculator

- Odd items (1, 3, 5, 7, 9): contribution = `answer - 1`
- Even items (2, 4, 6, 8, 10): contribution = `5 - answer`
- Participant SUS score = `2.5 × sum(contributions)` (range `0` to `100`)

Record participant objects in a JSON file following `responses.template.json` and run:

```bash
node evaluation/sus/calculate.js evaluation/sus/responses.json --out evaluation/results/sus.json
```
