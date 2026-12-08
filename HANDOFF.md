# Handoff, fall 2026 to spring 2027

Where NUHire stands at the end of the fall 2026 semester, for whoever picks it
up next. Read this first, then [AGENTS.md](AGENTS.md) before you write code.

## Setup

You need Docker Desktop, git and Node 22 (`nvm use` reads `.nvmrc`).

```bash
git clone git@github.com:Oasis-NEU/NUHire.git
cd NUHire
npm install
npm run all
```

`npm run all` starts MySQL, Keycloak, the API and the frontend in Docker with
hot reload, one pane per service. Open http://localhost:3000.

- **Logins:** `advisor@northeastern.edu` and `student1` to `student3@northeastern.edu`,
  password `nuhire`. `npm run seed` adds a 30-student class (`advisor01@example.test`,
  `student01` to `student30@example.test`, same password).
- **Use a private window for a second role.** Keycloak keeps one login per browser.
- **Keycloak re-imports its realm on restart,** so seeded users disappear. Run
  `npm run seed` again.
- **Never use `npm run dev` in `api/`.** See AGENTS.md, "Running it".

The full runbook is [.local/README.md](.local/README.md). Test tooling (seed,
load test, race test) is in [.local/tests/README.md](.local/tests/README.md).

## How the code is organized

| Where                                | What                                                             |
| ------------------------------------ | ---------------------------------------------------------------- |
| `frontend/`                          | Next.js 15 App Router, React 19, Tailwind. One folder per screen |
| `frontend/src/hooks`, `lib`, `types` | shared hooks, helpers and the one copy of each type              |
| `api/src/routes`                     | path to controller, plus the auth middleware for each route      |
| `api/src/controller`                 | request handling                                                 |
| `api/src/repository`                 | data access through Prisma, one file per area                    |
| `api/src/config/socket.ts`           | all real-time behaviour                                          |
| `database-files/`                    | schema dump and numbered migrations (dbmate owns the schema)     |
| `.local/`                            | local stack, seed, load and race tests                           |

A request goes routes, then controller, then repository. Almost every query is
scoped by `(group_id, class)`; leave out `class` and data leaks across
sections. AGENTS.md has the 12 rules and why each one exists.
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the longer version.

## How changes get merged

- Work happens in **Oasis-NEU/NUHire**, a fork of Khoury-Co-op/NUHire.
- Every PR needs the "All checks passed" CI gate and one code owner approval,
  then goes through GitHub's merge queue. The rules are in
  [.github/rulesets/main.json](.github/rulesets/main.json) and
  [.github/workflows/ci.yml](.github/workflows/ci.yml).
- CodeRabbit comments on every PR and never blocks.
- **Nothing deploys from the Oasis repo.** `deploy.yml` only runs in the Khoury repo.

## How deploys work with Khoury

- **Hosting stays on Khoury infrastructure.** Production is one VM running
  Coolify inside the university network. Khoury Systems handles SSL and DNS.
  The agreement with Khoury rules out hosting it anywhere else.
- **Two environments, two branches, both in Khoury-Co-op/NUHire:**
  - push to `dev` deploys the dev instance (`COOLIFY_WEBHOOK_DEV`)
  - push to `main` deploys production at nuhire.khoury.northeastern.edu (`COOLIFY_WEBHOOK_PROD`)
  - Both run on the Khoury self-hosted runner `khoury-coop-nuhire-runners`.
- **Releasing** is a PR from a branch in the Oasis repo into Khoury `dev`.
  Check it on dev, then dev goes to Khoury `main`.
  [Khoury-Co-op/NUHire#64](https://github.com/Khoury-Co-op/NUHire/pull/64) did
  this for September to November.
- **Versions.** The root `package.json` holds the app's version. Bump it with
  `npm run version:set 1.1.0` in the release PR, which also updates the api and
  frontend copies and the lockfiles. CI fails if any of them differs.
- **Who to ask.** James owns the Khoury repo. Khoury Systems gives out Coolify
  access (deploys, logs, env vars), with invites going to northeastern emails.
- **Secrets.** They live in Coolify env vars, never in the repo. Khoury
  generates the Keycloak client secret. The Gmail app password and the realm
  signing keys have no owner yet.
- **One replica only.** `onlineStudents` is still in API memory, so keep the
  Coolify service at one instance.
- **No monitoring.** There is no error tracking or alerting on prod yet.

## What got done this semester

About 150 PRs merged into Oasis main. The big pieces:

- **Reliability for a live class.** Group barriers moved into the database
  (`Step_Completion`), so an API restart no longer strands groups. Absent and
  late students no longer block their group. Every gate has a professor
  override and a polling fallback. A 30-student load test and a race test run
  locally and in CI.
- **Security.** Students can no longer fake teacher actions, skip steps or read
  other groups' data. Raw MySQL errors no longer reach the browser. Dead
  endpoints that exposed classmates' data are gone.
- **New features:**
  - class sessions, with professor-released results
  - joining a class by code, from the student dashboard
  - group votes with majority, revote and professor tiebreak (API only)
  - per-step reset
  - the live view for professors, present mode and the class debrief page
  - the group shortlist step removed: resume votes pick the four candidates
- **Resume screener.** Gemini scores and explains resumes against job keywords,
  with contact details stripped and a guard that refuses real resumes unless
  `SCREENER_ALLOW_REAL_RESUMES` is on. Read the README warning before turning it on.
- **Design system.** Dylan's Figma colors, font and shared components, plus the
  new landing page, student dashboard and navbar, resume review, live view
  overview, notebook panel and the session header with the four-step stepper.
- **Code health.**
  - CI covers format, lint, types, build, tests, migrations, the seed and audit.
  - dbmate migrations and Prisma's query API arrived, and SQL is moving into
    repositories one area at a time.
  - Dead code is gone, the `@/` import alias is in, and axios was dropped.

The last PRs of the semester, all merged:

- **Interview screen (OAS-362, [#220](https://github.com/Oasis-NEU/NUHire/pull/220)):**
  the Strong / Mixed / Weak "Watch the interviews" screen, with migration 020.
  Debrief and present mode still read the old 1 to 10 columns, which the
  screen fills from each call.
- **Release results ([#222](https://github.com/Oasis-NEU/NUHire/pull/222)):**
  from the live view and present mode, plus the instructions card, step names
  and dashboard chip.
- **Join a class by code (OAS-408, [#217](https://github.com/Oasis-NEU/NUHire/pull/217)):**
  the card on the student dashboard.
- **Logout ([#219](https://github.com/Oasis-NEU/NUHire/pull/219)):** Log out
  now ends the Keycloak session too, so the next person on a shared lab
  computer has to sign in.
- **Resume vote access fixes ([#218](https://github.com/Oasis-NEU/NUHire/pull/218)):**
  votes are filed under the session's student and only during the resume step,
  and the shortlist stays hidden until interviews.

## What's left

**Before the pilot:**

1. **Release to Khoury.** Khoury `dev` is about 600 commits behind Oasis main,
   and production has none of this semester's work. Open the sync PR into
   `dev`, run a full class on dev, then promote to `main`.
2. **Full run.** Run the whole activity on dev as a professor with several
   students, two browsers per group.
3. **Rotate the committed secrets (SEC-14 in TICKETS.md).** These are in git
   history:
   - the Keycloak admin password in `keycloak/render.yaml` and `keycloak/realm-export.json`
   - the client secret
   - the realm keys
   - the Gmail app password

   Turn on secret scanning once they're rotated.

4. **Known bug from the [#206](https://github.com/Oasis-NEU/NUHire/pull/206)
   review.** After a professor rejects an offer, the make offer gate stays
   open, so one student can send the next offer without the group. Not fixed yet.
5. **[#207](https://github.com/Oasis-NEU/NUHire/pull/207) timing.** Groups
   already mid-activity when it deploys get new interview candidates. Deploy it
   between classes.

**Screens to finish from Dylan's Figma:**

- /about and /instructions still show the old screens.
- The student dashboard is missing its invite or class card, My classes and
  My resume.
- Waiting for group, Step 1 job description, Step 4 final pick (make offer) and
  student results still look like the old app.
- Professor dashboard, Manage class and Manage groups are only partly done.
- Loaders and error states should match
  [#203](https://github.com/Oasis-NEU/NUHire/pull/203) everywhere.

**Features with an API but no screen yet:**

- group votes ([#140](https://github.com/Oasis-NEU/NUHire/pull/140))
- reset a step ([#204](https://github.com/Oasis-NEU/NUHire/pull/204))

**Usability and edge cases** still need a pass at every step:

- every step should show the group, its members and who it is waiting on
- clear messages instead of blank screens or raw errors
- these cases, each fix with a test:
  - refresh mid-step
  - closed tab or lost connection
  - double clicks
  - two tabs for one student
  - two students acting at once
  - late joins and someone leaving
  - a student moved between groups
  - teacher actions mid-step
  - skipping steps by URL or back button
  - seeing another group's data

**Open PR** at the end of the semester. If it is still open, review and merge
it before touching login:

- [#223](https://github.com/Oasis-NEU/NUHire/pull/223): when Log out can't reach
  Keycloak, the next login ends the old Keycloak session first, so a shared lab
  computer still asks for a password

**Longer term:**

- move login to Khoury IT SSO
- add monitoring
- move `onlineStudents` out of memory so the API can run more than one replica
- finish moving SQL into repositories (CLEANUP.md)

## Where the tickets are

- **Linear** is the board. Ticket ids are `OAS-` plus older `TCH-`, `STU-`,
  `SEC-`, `INFRA-` and `REPO-` ones. PR titles start with the ticket id.
- **[TICKETS.md](TICKETS.md)** is the written backlog with file references and
  the original sequencing. Some items in it are already done, so check Linear
  and git log.
- **[SELF-WORK.md](SELF-WORK.md)** lists work that has no ticket yet, and who
  is touching which files.
- **[ONBOARDING.md](ONBOARDING.md)** and
  [ONBOARDING_TICKETS.md](ONBOARDING_TICKETS.md) are the first-week path for
  new people.
- **[CLEANUP.md](CLEANUP.md)** is the code tidy-up plan.
