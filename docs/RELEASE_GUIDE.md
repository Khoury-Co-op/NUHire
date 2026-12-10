# Release Guide

How to take what's merged into Oasis `main` to production. Work happens in
Oasis-NEU/NUHire, and deploys happen in Khoury-Co-op/NUHire: pushing to its
`dev` deploys the dev instance, and pushing to its `main` deploys production at
https://nuhire.khoury.northeastern.edu.

Each release is published twice on Khoury-Co-op/NUHire:

- a **pre-release** when Oasis `main` goes to Khoury `dev`
- a **full release** when Khoury `dev` goes to Khoury `main`

## 1. Bump the version

Versions are `major.minor.patch`:

- **major** for a change professors have to relearn, or one that breaks an old class
- **minor** for a new feature
- **patch** for fixes only

Branch from an up-to-date `main` and set the new version:

```sh
git switch main && git pull
git switch -c <your-ticket-branch>
npm run version:set 1.1.0
```

That writes the version into the root, `api` and `frontend` `package.json`
files and their lockfiles, so there's no `npm install` to run. Don't edit them
by hand.

## 2. Check it locally

```sh
npm run all
```

- The landing page footer at http://localhost:3000 shows `v1.1.0`
- http://localhost:5001/version answers `{"version":"1.1.0","commit":null}`

If both show the new version, commit.

## 3. Merge the bump into Oasis `main`

Open the PR into Oasis `main`. It needs "All checks passed" and a code owner's
approval like any other PR. CI fails if any of the six version files disagree.

## 4. Merge Oasis `main` into Khoury `dev`

Open a PR from Oasis `main` into `dev` on Khoury-Co-op/NUHire. Describe
everything in it, not only the version bump, since it carries every PR merged
since the last release.
[Khoury-Co-op/NUHire#64](https://github.com/Khoury-Co-op/NUHire/pull/64) is a
past one.

Merging it deploys the dev instance. Check that its landing footer and its
API's `/version` (the API is at the frontend's `NEXT_PUBLIC_API_BASE_URL`) show
the new version, then run a class with one teacher and two students, start to
finish.

## 5. Publish the pre-release

Write the notes by copying [RELEASE_NOTES_TEMPLATE.md](RELEASE_NOTES_TEMPLATE.md)
and filling it in from the PRs merged since the last release.

On https://github.com/Khoury-Co-op/NUHire/releases, click **Draft a new
release**:

1. Create a new tag `v1.1.0-beta`. You can't change a tag after the release is
   published
2. Target `dev`
3. Title the release with the tag
4. Click **Generate release notes**, delete everything except the
   `Full Changelog` line, and paste your notes above it. Its link compares the
   previous tag with this one
5. Check **Set as a pre-release**
6. Click **Publish release**

## 6. Prepare production

- Set any new or changed env vars from the notes' Infrastructure & Deployment
  section in Coolify
- Back up the production database. Migrations run when the API starts and are
  never rolled back, so the backup is the only way back from a bad one:

  ```sh
  mysqldump -h <host> -u <user> -p <database> > nuhire-before-v1.1.0.sql
  ```

## 7. Merge Khoury `dev` into Khoury `main`

Open a PR from `dev` into `main` on Khoury-Co-op/NUHire and merge it. Merging
deploys production.

Then check that the landing footer on https://nuhire.khoury.northeastern.edu and
the production API's `/version` show the new version, and log in as a teacher and
open a class.

## 8. Publish the full release

Draft a new release the same way as step 5, except:

- the tag is `v1.1.0`, with no `-beta`
- it targets `main`
- the notes are the pre-release's notes. If several pre-releases went out since
  the last full release, combine all of their notes
- the generated `Full Changelog` link starts from the last pre-release. Change
  its first tag to the last full release, so it covers everything since then
- check **Set as the latest release** instead of **Set as a pre-release**

## If production breaks

Revert the `dev` into `main` merge on Khoury-Co-op/NUHire, which redeploys the
previous code. If a migration damaged data, restore the backup from step 6 too,
because reverting the code doesn't undo a migration.
