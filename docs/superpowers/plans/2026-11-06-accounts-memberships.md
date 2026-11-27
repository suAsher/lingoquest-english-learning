# Accounts and memberships implementation plan — v0.14

**Goal:** Deliver real personal accounts, isolated cloud learning, manual paid memberships and an owner administration console on the existing host.

**Architecture:** Same-origin Fastify API, independent SQLite/WAL, server sessions and entitlements; React account shell wraps existing learning. Preserve guest data. No paid external provider activation.

**Tech stack:** React/TypeScript/Vite; Node22, Fastify5, better-sqlite3, zod, nodemailer, OTPAuth; existing HTTPS Nginx/systemd.

## Work and ownership

- [x] Inspect current data, runtime and deployment; user chooses email/password + manual settlement and supplies owner email.
- [x] Define contracts and limits in sibling design specification; user delegates decisions, no additional design approval needed.
- [x] Root: API foundation/config/error handling/DB/backups/deployment; package and runtime build; shared client types.
- [x] Auth worker: `server/auth*`, `server/security*`, sessions, OTP/SMTP/TOTP, bootstrap CLI, node tests. Write failing abuse/lifecycle tests, then implement. Expose ctx.auth contract.
- [x] Billing worker: `server/billing*`, `server/admin*`, membership/plan/order/audit settings tests. Transactional approval, refund record, role and last-owner guards. No client-trusted payment status.
- [x] Cloud worker: `server/progress*`, `src/account/cloud*`, account storage bridge, `App.tsx` and learning persistence integration. Test ownership/CAS/cache namespaces and late callbacks before implementation.
- [x] Account UI worker: account API client/types integration, session provider/shell, registration/login/activation/security, membership/orders. Tests cover no-provider and pending/manual states, never label pending as paid.
- [x] Admin UI worker: `src/admin/*`, paginated users, account actions, plans/orders/settings/audit and explicit reauthentication. No secrets retained after the one-time display.
- [x] E2E: real local API + browser account isolation, owner bootstrap/TOTP, manual order/renewal, cloud restore/conflict, logout and disabled user. Keep production live smoke read-only except isolated test accounts with scoped cleanup.
- [x] Review: specification coverage, independent security/code review, fix all critical/high findings.
- [x] Verification: node/API coverage≥80%, Vitest coverage≥80%, existing regression, build/PWA/media checks, npm audit, fresh-DB and restore smoke under Node22.
- [x] Deploy: backup Nginx/site; install isolated service and data directory; migrate; owner bootstrap token into private local handoff; verify health/session/CSRF/permissions; deploy frontend; atomic rollback retained.
- [x] Public verification, document actual provider state and manual-payment activation prerequisites; owner activates own account and chooses password.

## Required commands and expected outcomes

`npm --prefix server test`: API lifecycle/ownership/CSRF/TOTP/OTP/order/CAS tests pass against isolated SQLite databases.

`npm --prefix server run test:coverage`: core API statements/branches/functions/lines meet80%; exclude CLI entrypoints only if exercised by separate smoke.

`npm run test:coverage -- --maxWorkers=2`: existing and new React/domain behavior pass, ≥80% configured coverage.

`npm run build`, `npm run test:pwa`, `npm run test:media`, `npm run test:practice-media`, `npm run test:conversation-media`: immutable media content and no API caching.

`npm run test:e2e` plus dedicated account configuration: guest regression remains green; account journeys use actual backend without fake successful payments/providers.

Deploy only after sensitive lifecycle/authorization review passes. Preserve exact owner activation token out of tool outputs, public files, logs, screenshots and source. Recovery/activation document is a private handoff, not a default password.

## 完成记录（2026-11-07）

前端1,147测试、服务器Node22与本机Node24后端58测试、原学习117浏览器流程及最终账号3流程通过；13项原流程按平台跳过。独立安全审查无未解决P1/P2。最终前端b87edc9df79db043；API0.14.0-87d63432ca5a。可信HTTPS公网账号专项通过，测试用户已精确清理。私有激活入口由所有者本人领取；真实SMTP、短信和在线收款未配置且关闭，人工收款需所有者填写说明后开启。真实系统权限与长期学习效果仍待实测。
