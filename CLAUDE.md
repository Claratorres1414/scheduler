# Scheduler

The README is in Portuguese and is written for students. The knowledge base (`INDEX.md` and `knowledge/`) is left out on purpose: students generate it in class with the kb-generator skill.

## Getting the environment running

When asked to set up, run or fix the local environment:

1. Run `node scripts/doctor.mjs` (same as `pnpm run doctor`; plain `pnpm doctor` is pnpm's own command). It checks Node, pnpm, dependencies, database, Docker, Grafana and ports, and prints the fix for each failure.
2. Apply the fixes in the order printed, then run the doctor again until it reports no problems.
3. Start the app with `pnpm dev` (API on 3001, web on 5173) if it is not running yet.

Setup from scratch is `corepack enable pnpm`, `pnpm install`, `pnpm db:setup`, `docker compose up -d lgtm`, `pnpm dev`.

Ask the user before installing system software (Node, Docker Desktop), running commands with `sudo` or as administrator, or deleting `apps/api/dev.db` (it holds the student's data). If the machine still fails after that, suggest GitHub Codespaces: the repo has a `.devcontainer` that does the whole setup.
