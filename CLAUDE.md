# KaamSetu: instructions for AI assistants

Before doing any work in this repository:

1. Read [RULEBOOK.md](RULEBOOK.md). Every rule applies to every change.
2. Read [ROADMAP.md](ROADMAP.md). Work only on the current phase, in order.
3. **Never commit.** Do not run `git init`, `git add`, `git commit`, `git push` or anything that changes git history. The project owner commits by hand.

Before saying a phase is done:

- `npm run check:rules` passes
- `npm test` passes
- the Phase Gate checklist is filled in under "Gate records" in ROADMAP.md

Useful commands:

```
npm run db:start      # local MongoDB replica set on port 27018
npm run dev           # server + client
npm test              # server tests (in-memory replica set)
npm run check:rules   # automated rule checks
npm run seed          # fake demo data
```
