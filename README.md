# NUHire

![NUHire](frontend/public/nuhire_vector.png)

A hiring simulation used as a live, instructor-led activity in Khoury CS1210
(Intro to Co-op). Students play the employer: read a job description, review
resumes, watch recorded interviews, and extend one offer. A professor runs the
class in real time.

It replaces a pen-and-paper activity called "employer for a day." The learning
outcome is understanding what a hiring manager actually looks for in a resume.

## How it works

**Students**, in groups of 3 to 5, move through six steps:

1. **Job Description** — read the role the group is hiring for
2. **Resume Review** — review 10 resumes individually, on a timer
3. **Group Resume Review** — agree on 4 candidates to interview
4. **Interview Stage** — watch recorded interviews and rate answers
5. **Make an Offer** — pick one candidate and send the offer to the professor
6. **Employer Panel** — not yet built

**The professor** imports a class roster, assigns students to groups, assigns
each group a job, starts the activity, sends curveball events during the
interview stage (a candidate no-showing, for example), and accepts or rejects
each group's final offer.

Groups move through steps together. Several steps wait for every member to
finish before anyone continues.

## Stack

|          |                                                               |
| -------- | ------------------------------------------------------------- |
| Frontend | Next.js 15 (App Router), React 19, Tailwind, Socket.IO client |
| API      | Express, TypeScript, Socket.IO, Passport                      |
| Database | MySQL                                                         |
| Auth     | Keycloak (OIDC), moving to Khoury IT SSO                      |
| Local    | Docker (every service runs in a container)                    |
| Deploy   | Coolify on a Khoury self-hosted runner                        |

Real-time behaviour runs over Socket.IO. Groups occupy a room named
`group_<group_id>_class_<crn>`, which carries shared checkboxes, professor
popups, step transitions, and offer approvals.

## Running it locally

See **[.local/README.md](.local/README.md)** for the full runbook, including
seeded test accounts.

You need **Docker Desktop**, **git**, and **Node 22** (`nvm use`). The app
runs in Docker; Node runs `npm run all` and the checks on your machine. On
Windows, Docker Desktop needs WSL2.

```bash
git clone git@github.com:Oasis-NEU/NUHire.git
cd NUHire
npm run all
```

That builds and starts MySQL, Keycloak, the API and the frontend, and reloads
the API and frontend when you save. Open http://localhost:3000 once the logs settle. Ctrl+C stops everything.

### Test logins

Seeded into the local Keycloak realm and the local database. **Password is
`nuhire` for all four.**

| Email                       | Role    |
| --------------------------- | ------- |
| `advisor@northeastern.edu`  | teacher |
| `student1@northeastern.edu` | student |
| `student2@northeastern.edu` | student |
| `student3@northeastern.edu` | student |

For a full class of 30, run `npm run seed`: it adds `advisor01@example.test` and
`student01@example.test` to `student30@example.test` (same password). See
[`.local/tests/README.md`](.local/tests/README.md). `npm run load` then walks
all of them through the activity at once; results are in
[`docs/LOAD_TEST.md`](docs/LOAD_TEST.md).

These are fake accounts in a local-only stack. The password is already in
`.local/realm-export.json`, which is how the realm gets seeded. Nothing here
touches a real system.

Two things that catch everyone out:

- **One browser holds one login.** Keycloak SSO is shared across tabs, so a new
  tab silently keeps your first identity. Use a private window for the second role.
- **A student sees a waiting screen** until a teacher starts their group and
  assigns it a job. That is not a bug. Log in as the advisor first and do that.

`/mod-signin` is a separate legacy login (`admin` / `admin`) that only gates the
page for adding new teachers. The landing page no longer links to it, so type
the URL. You do not need it.

## Resume screener

The screener sends resumes to Google's Gemini, with contact details stripped
first, for a written explanation of each keyword score. Two settings in
`api/.env` control it:

| Variable                      | Default | What it does                                                                                                                |
| ----------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GEMINI_API_KEY`              | unset   | The Gemini key. Unset, nothing is screened.                                                                                 |
| `SCREENER_ALLOW_REAL_RESUMES` | `false` | Off, only the fictional sample resumes are sent. Any other, the ten defaults included, is refused and never leaves the API. |

> **Do not turn on `SCREENER_ALLOW_REAL_RESUMES` with a free-tier key.** On
> the free tier, Google uses what is sent "to provide, improve, and develop"
> its products, and "human reviewers may read, annotate, and process your API
> input and output". Its terms say not to send it personal information. A
> stripped resume still is: a student's school, jobs and dates identify them.
> Only the fictional sample pack, which a professor loads into a class on
> `/new-pdf`, is sent with the flag off: it says on every page that it is made
> up. The ten default resumes are not, because most of them carry realistic
> contact details ([ATS_DECISION.md](docs/ATS_DECISION.md)).
> On a paid key, Google does not use prompts or responses to improve its
> products. Source: the [Gemini API terms](https://ai.google.dev/gemini-api/terms),
> "Unpaid Services" and "Paid Services".

## Contributing

Read **[AGENTS.md](AGENTS.md)** first. It covers the architecture, the conventions,
and a set of rules that exist because the obvious approach is wrong in several
places here. It is written for AI coding agents but applies to everyone.

**[TICKETS.md](TICKETS.md)** is the backlog, with file references.

## Repo layout

```
api/                 Express API
frontend/            Next.js app
database-files/      MySQL schema
keycloak/            realm export
.local/              local dev stack and runbook
docs/archive/        historical docs, do not follow
```

## History

Built by Khoury co-ops starting spring 2025, then extended through late 2025.
Deployment moved to Khoury infrastructure in spring 2026. Everyone who wrote the
original code has since left.

Docs in `docs/archive/` describe an older Render and Railway deployment with
Google OAuth. None of that is current. Treat them as history.
