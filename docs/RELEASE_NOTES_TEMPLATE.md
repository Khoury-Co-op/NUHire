<!--
Release notes template. Copy this file's raw text into the description of the
GitHub Release on Khoury-Co-op/NUHire, then fill it in.

Delete every section with nothing in it. These comments don't show on the
release, so they can stay.
-->

# 🚀 Release Notes vX.Y.Z

<!-- The day it went live, and the commit GET /version reports on production. -->

Released YYYY-MM-DD · commit `abc1234`

## 🎯 Features

<!-- One heading per change a professor or student will notice, in their words. -->

### Big change

- What it does and who it's for
- Oasis PR links

### Other changes

<!-- Drop this heading if there's no big change above. -->

- Smaller changes, one line each

## 🏗 Infrastructure & Deployment

<!--
What whoever deploys has to do: new or changed env vars in Coolify, Keycloak
changes, compose or Dockerfile changes. Write "None" rather than deleting this
section, so readers know it was checked.
-->

- Set `NEW_VAR` in Coolify before deploying

## 🔒 Security & Monitoring

- Auth, permissions, secrets, logging, health checks

## 📊 Data Model

<!-- Migrations run when the API starts. Say whether each can be undone. -->

- New tables or columns, and the migration that adds them

## ⚡ API Features

- New or changed endpoints

## 💎 Code Quality

- Refactors, tests, lint and type changes

## 🎨 User Interface

- Visual changes that aren't a feature on their own

## 🤖 GitHub Actions

- CI and deploy workflow changes

## 🐛 Bug Fixes & Improvements

- **What was broken:** what fixed it

## 📝 Documentation

- New or rewritten docs

## 🔄 Future Enhancements

- What's planned next, and known issues still open

<!-- The first release has no previous tag. Link https://github.com/Khoury-Co-op/NUHire/commits/vX.Y.Z instead. -->

**Full Changelog:** https://github.com/Khoury-Co-op/NUHire/compare/vPREVIOUS...vX.Y.Z
