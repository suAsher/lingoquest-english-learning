---
name: lingoquest-release
description: Ship a finished LingoQuest version — bump the version, run all tests, deploy site + API (+ speech) to the Aliyun container server with scripts/deploy.sh, verify, record it and push to GitHub. Use whenever a version is done or the user says deploy / 上线 / 发布 / 推送.
---

# Releasing LingoQuest

The owner's standing rule: every finished version is deployed and pushed without asking again.

## 1. Version
Bump the same version everywhere (search the old one first: `grep -rn "0.X.Y" package.json server/package.json src/components/AppChrome.tsx miniprogram/config.js`):
- `package.json`, `package-lock.json` (lines 3 and 9), `server/package.json`, `server/package-lock.json` (lines 3 and 9)
- `src/components/AppChrome.tsx` ("LingoQuest vX.Y.Z"), `miniprogram/config.js` (`version`)
- The API health version is read from `server/package.json`.

## 2. Tests (all must pass)
```sh
NODE_OPTIONS=--no-experimental-webstorage npx vitest run   # web, ~1,500 tests
npm --prefix server test                                  # API
npm run test:miniprogram                                  # mini program pages against a real API
npm run test:accounts                                     # real-browser account flows (Playwright, chrome)
```
`npm run build` also checks content (listening, vocab, audio) and rebuilds `miniprogram/lib/core.js`.
After changing anything imported by `src/learning/validation.ts`, confirm `grep -c "\.glob" server/runtime/progress-validator.mjs` is 0 (no Vite-only APIs in shared code).

## 3. Deploy
```sh
sh scripts/deploy.sh            # site + API; add --speech only if speech-worker/ changed
```
It backs up the database first, builds the API image on the server, switches the static site atomically, and checks that the public `index.html`/`sw.js` equal the build. Read `deploy/docker/README.md` for what runs where.

Database schema changes: make them idempotent in `initializeAuthTables`/module init, test them on a copy of the live backup first (see the 0.24 migration test in `server/tests/account.test.mjs`).

## 4. Record and push
- Add a dated section at the top of `docs/deployment.md` (what changed, test counts, what is NOT verified, rollback).
- Short note in `README.md` if users see a change.
- Commit (end with the current Co-Authored-By line), then:
```sh
git branch -f main HEAD
git push git@github.com:suAsher/lingoquest-english-learning.git feat/ai-roleplay-coach:feat/ai-roleplay-coach feat/ai-roleplay-coach:main
```
(The `origin` remote is HTTPS without credentials; the SSH URL works.)

## 5. Mini program
If `miniprogram/` changed, follow the `lingoquest-miniprogram` skill to preview or upload.

## Never
- Never put API keys, AppSecrets or passwords in commits, commands' output or chat. They live only in `/etc/lingoquest/api.env` on the server.
- Never delete server data or force-push without the owner's explicit yes.
