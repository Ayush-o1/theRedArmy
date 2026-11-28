# theRedArmy documentation

theRedArmy is a self-hosted service for regression-testing LLM prompts: test suites, background workers on a PostgreSQL job queue, baseline comparison and a CI gate. The [project README](../README.md) is the one-page overview; this index is the way into everything else.

Live: [website](https://theredarmy.onrender.com) · [demo application](https://theredarmy-app.onrender.com) · [releases](https://github.com/Ayush-o1/theRedArmy/releases)

## Start

| Document                               | Read it when you want to…                                                             |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| [setup.md](setup.md)                   | run theRedArmy locally, run the tests, or fix a setup problem (troubleshooting table) |
| [configuration.md](configuration.md)   | look up an environment variable, its default and what it affects                      |
| [learning-guide.md](learning-guide.md) | understand the whole project from first principles, step by step                      |

## Understand

| Document                             | Read it when you want to…                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| [architecture.md](architecture.md)   | see the components, request flows, the job queue, failure handling and the security model |
| [database.md](database.md)           | know what each table, constraint and index is for                                         |
| [api.md](api.md)                     | call an endpoint, browser or CI                                                           |
| [decisions.md](decisions.md)         | know why something was built the way it was, and what was traded away                     |
| [design-system.md](design-system.md) | change the UI or the website: tokens, components, accessibility rules                     |

## Operate

| Document                       | Read it when you want to…                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| [deployment.md](deployment.md) | understand how the public demo is hosted, or host your own instance                       |
| [operations.md](operations.md) | deploy, roll back, read logs, rotate a secret or investigate an incident on the live demo |
| [ci-cd.md](ci-cd.md)           | understand the repository's CI, or use theRedArmy as a regression gate in yours           |
| [testing.md](testing.md)       | run a test level, add a test, or see what is and is not covered                           |

## Contribute

- [CONTRIBUTING.md](../CONTRIBUTING.md): conventions and the checks a change must pass.
- [SECURITY.md](../SECURITY.md): reporting a vulnerability, and the controls in place.
- [CHANGELOG.md](../CHANGELOG.md): what changed in each release.

## Background

| Document                                                     | Contents                                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| [research.md](research.md)                                   | how the problem was chosen, with sources                                            |
| [research-and-design-audit.md](research-and-design-audit.md) | product research, the measured UI audit and the design decisions behind release 1.1 |
| [PRODUCT_IMPROVEMENT_PLAN.md](PRODUCT_IMPROVEMENT_PLAN.md)   | the phased plan for release 1.1 and its status                                      |
| [repository-audit.md](repository-audit.md)                   | the repository quality audit from release 1.0                                       |

## Where things live in the code

| Path                    | What it is                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `src/server.js`         | API process entry point                                                            |
| `src/worker.js`         | worker process entry point                                                         |
| `src/all.js`            | migrations, then API and worker as two child processes (single-container hosting)  |
| `src/engine/`           | run execution: queue SQL, job processing, retries, rate limiter, cache, assertions |
| `src/modules/`          | one folder per resource: `*.routes.js` (HTTP) and `*.service.js` (data and rules)  |
| `public/`               | the application UI: plain JavaScript modules, no build step                        |
| `public/css/tokens.css` | design tokens shared by the application and the website                            |
| `site/`                 | the public website, built by `scripts/build-site.sh`                               |
| `prisma/`               | schema and migrations                                                              |
| `scripts/`              | seed data, the deployment smoke test, screenshot capture and the website build     |
| `test/`, `e2e/`         | unit and integration tests; Playwright browser tests                               |
