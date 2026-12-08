# Self-directed work

For work that isn't on the board yet. You don't need permission to start, but
write it down here first.

## Why

We share one repo, and most merge pain is two people quietly editing the same
file for days. An entry here means teammates and AI agents can see your files
are in flight, and Aarav can turn it into a Linear ticket so it counts.

**The "files" line is the load-bearing part.** If you fill in nothing else, fill
in that.

## How

1. Copy the template into **In progress**, fill it in, push it
2. Ping Aarav so he can write the ticket
3. Start building, don't wait
4. Move it to **Done** with the PR link when it merges

Check [TICKETS.md](TICKETS.md) first, it might already exist. Dropping an idea
is fine, move it to Done and say why in a line.

**If it touches auth, sockets, schema, or deploy, talk to Aarav before you
start.** Those break in ways you won't see until a full class is on it.

## Template

```markdown
### <title>

- **Who:**
- **What:** one or two sentences
- **Why it matters:**
- **Files:** best guess is fine
- **Touches auth / sockets / schema / deploy?**
- **Size:** hours or days
- **Status:** planning | building | in review
- **Branch:**
- **Linear:** (Aarav fills in)
```

## In progress

### An API restart no longer strands the resume review

- **Who:** Audrey
- **What:** `res-review` re-sends its completion on every reconnect and unlocks Next only on the barrier (event or poll); `res-review-group` ignores a `moveGroup` for its own page. Part 1 of OAS-231.
- **Why it matters:** a 5s API crash stranded 4 to 21 of 29 students in load tests
- **Files:** `frontend/src/app/res-review/page.tsx`, `frontend/src/app/res-review-group/page.tsx`, `frontend/src/types/index.ts`, `.local/tests/load-tests/student.mjs`, docs
- **Touches auth / sockets / schema / deploy?** sockets: re-emits the existing `userCompletedResReview`
- **Size:** hours
- **Status:** in review
- **Branch:** see [#106](https://github.com/Oasis-NEU/NUHire/pull/106)
- **Linear:** OAS-236

### Interviews and make offer survive a restart, and the teacher can unstick make offer

- **Who:** Audrey, finished by Aryan
- **What:** `/interview-stage` re-joins its room on every reconnect; make offer re-sends the student's own confirmation on reconnect, follows `moveGroup`, and opens its "everyone confirmed" gate when the teacher releases it. `/live-class` can unstick a group at make offer, and its row there also offers Release, which lets the group make its offer. `POST /resume/vote` retries when MySQL picks it as a deadlock victim. Part 2 of OAS-231.
- **Why it matters:** a group with one absent or disconnected member had no way past make offer, and a reconnect during interviews missed `moveGroup`
- **Files:** `frontend/src/app/interview-stage/page.tsx`, `frontend/src/app/makeOffer/page.tsx`, `frontend/src/app/live-class/page.tsx`, `frontend/src/app/res-review/page.tsx`, `frontend/src/hooks/useBarrierReleased.ts` and `useOfferGateReleased.ts` (new), `api/src/routes/group.routes.ts`, `api/src/app.ts`, `api/src/config/database.ts`, `api/src/controller/resume.controller.ts`, `api/src/controller/offerGate.controller.ts` and `api/src/repository/offerGate.repository.ts` (new), `.local/tests/load-tests/*`, `.local/tests/races/*`, docs
- **Touches auth / sockets / schema / deploy?** sockets: one new server event, `offerGateReleased`, sent to the group room. No schema change: it writes `Step_Completion` rows for `offer`, which the enum already allows
- **Size:** days
- **Status:** in review
- **Branch:** see [#206](https://github.com/Oasis-NEU/NUHire/pull/206), replacing [#119](https://github.com/Oasis-NEU/NUHire/pull/119)
- **Linear:** OAS-237

### Merge PRs through a merge queue

- **Who:** Audrey Ng
- **What:** Run CI on `merge_group` and record the merge queue in `.github/rulesets/main.json`, so PRs no longer need **Update branch** each time another one merges.
- **Why it matters:** "Require branches to be up to date" makes every open PR update and rerun CI after each merge.
- **Files:** `.github/workflows/ci.yml`, `.github/rulesets/main.json`, `cspell.json`
- **Touches auth / sockets / schema / deploy?** No. CI and merge rules only; `deploy.yml` is unchanged.
- **Size:** hours
- **Status:** in review
- **Branch:** `audreyng/merge-queue`
- **Linear:** (Aarav fills in)

### Import frontend modules through the @/ alias

- **Who:** Audrey Ng
- **What:** Add a `@/*` path to `frontend/tsconfig.json` and `vitest.config.mts`, switch every parent-relative (`../`) import in `frontend/src` to it, and add an ESLint rule against new ones.
- **Why it matters:** `../../../lib/...` chains break when a file moves. It edits an import line in about 60 files, so it conflicts with any open frontend branch.
- **Files:** `frontend/src/**` (imports only), `frontend/tsconfig.json`, `frontend/vitest.config.mts`, `eslint.config.mjs`
- **Touches auth / sockets / schema / deploy?** No
- **Size:** hours
- **Status:** in review
- **Branch:** `audreyng/oas-391-use-path-alias-for-frontend-imports`
- **Linear:** OAS-391

### Start the dev API only after its first compile

- **Who:** Shlok Patel
- **What:** In the dev API container, start `node --watch` once `tsc --watch` has finished its first compile, rather than alongside it.
- **Why it matters:** That first compile rewrites `dist/`, so the server restarts just after its healthcheck has passed. A request in that window gets `ECONNRESET`, which is why the "Simulated class" CI job fails now and then (#144 and #145 both hit it).
- **Files:** `api/dockerfile.dev`, `compose.dev.yaml`
- **Touches auth / sockets / schema / deploy?** No. Local dev and CI only; production builds from `api/dockerfile`.
- **Size:** hours
- **Status:** building
- **Branch:** `patels15/dev-api-start-after-compile`

### Keep the keyboard inside the reset confirmation

- **Who:** Shlok Patel
- **What:** Make the ERASE confirmation hold keyboard focus, so Tab cannot reach the job picker behind it and Escape still cancels after a click on the backdrop. Also make Cancel look disabled while an erase runs, and log a failed preview.
- **Why it matters:** One Tab from Cancel left the dialog. From there a professor could change the selected job underneath it, which changes what the erase assigns.
- **Files:** `frontend/src/app/components/manageGroups/ResetWorkConfirmModal.tsx`
- **Touches auth / sockets / schema / deploy?** No
- **Size:** hours
- **Status:** building
- **Branch:** `patels15/reset-confirm-modal-fixes`

## Done

_Move entries here when they merge or get dropped._

### Log out ends the Keycloak session too

- **Who:** Aarav
- **What:** Log out posts the refresh token Keycloak issued at login to the realm's logout endpoint before ending NUHire's session, with a 3 second timeout so a Keycloak outage never blocks it.
- **Why it matters:** Log out left the Keycloak SSO cookie in place, so on a shared lab computer the next student to press "Continue with school login" was signed straight in as the previous one.
- **Files:** `api/src/config/keycloakLogout.ts`, `api/src/config/passport.ts`, `api/src/controller/auth.controller.ts`, `api/src/models/AuthRequest.ts`, `api/src/models/User.ts`, `api/src/types/express.d.ts`, `api/test/keycloakLogout.test.ts`
- **Touches auth / sockets / schema / deploy?** Auth. Once login moves to Khoury IT SSO, this endpoint changes with it.
- **Size:** hours
- **Status:** merged 2026-12-08
- **Branch:** [#219](https://github.com/Oasis-NEU/NUHire/pull/219)
- **Linear:** none

### npm run all shows each local service in its own pane

- **Who:** Audrey Ng
- **What:** `npm run all` opens the local stack in `mprocs`, a terminal UI: one pane runs `docker compose up --watch` as before, and one pane per service shows only that service's logs.
- **Why it matters:** `npm run all` interleaves four services' logs in one terminal, so the API error you are looking for scrolls past under Keycloak and MySQL output.
- **Files:** `mprocs.yaml`, `.local/follow-logs.mjs`, `.local/README.md`, `package.json`, `package-lock.json`, `cspell.json`, `.gitignore`, `README.md`, `ONBOARDING.md`
- **Touches auth / sockets / schema / deploy?** No. Local dev only, but it changes what everyone's `npm run all` looks like.
- **Size:** hours
- **Status:** merged 2026-12-05
- **Branch:** [#202](https://github.com/Oasis-NEU/NUHire/pull/202)
- **Linear:** none

### Readable hover on the navbar's Notes and Instructions buttons

- **Who:** Shlok Patel
- **What:** Give the red Notes and Instructions buttons red text on their white hover background.
- **Why it matters:** Both turn white on hover but keep their white text, so the label disappears. On a phone the hover sticks after a tap, so the Notes button stays blank while its panel is open.
- **Files:** `frontend/src/app/components/note.tsx`, `frontend/src/app/components/navbar.tsx`
- **Touches auth / sockets / schema / deploy?** No
- **Size:** hours
- **Status:** dropped 2026-12-01. #150 merged into #148's branch, then the notebook side panel (OAS-361) removed `note.tsx` and the navbar's Notes and Instructions buttons on `main`, so the fix had nothing left to apply to.
- **Branch:** [#150](https://github.com/Oasis-NEU/NUHire/pull/150)

### Absent students no longer block their group

- **Who:** Audrey
- **What:** gates count only students who showed up since their group started (`Users.present_at`), so a student on the roster who never logs in no longer holds the group. Part 1 of the late/absent pair; late students rejoining is part 2.
- **Why it matters:** one absent student kept a whole group at "3 of 4" for the rest of the class
- **Files:** `api/src/config/socket.ts`, `api/src/controller/group.controller.ts`, `api/src/controller/interview.controller.ts`, `frontend/src/app/live-class/page.tsx`, `frontend/src/types/index.ts`, `database-files/migrations/006-users-present-at.sql`, `database-files/Pandployer.sql`, `.local/tests/seed/scenarios.mjs`, docs
- **Touches auth / sockets / schema / deploy?** sockets and schema; talked to Aarav
- **Size:** days
- **Status:** merged 2026-10-13
- **Branch:** [#41](https://github.com/Oasis-NEU/NUHire/pull/41)
- **Linear:** TCH-16 (first checkbox)

### Late students can rejoin their group

- **Who:** Audrey
- **What:** a student who arrives after their group finished the solo resume review is offered the group's current step on the dashboard and skips the review. Part 2 of the late/absent pair; builds on #41.
- **Why it matters:** a student 15 minutes late did 10 timed reviews alone while the group waited
- **Files:** `api/src/config/steps.ts`, `api/src/controller/catchUp.controller.ts`, `api/src/routes/group.routes.ts`, `api/src/config/socket.ts`, `frontend/src/app/components/useCatchUp.tsx`, `frontend/src/app/dashboard/page.tsx`, `frontend/src/lib/api.ts`, docs
- **Touches auth / sockets / schema / deploy?** sockets: one emit of the existing `studentAddedToGroup` event
- **Size:** days
- **Status:** merged 2026-10-13
- **Branch:** [#42](https://github.com/Oasis-NEU/NUHire/pull/42)
- **Linear:** STU-21
