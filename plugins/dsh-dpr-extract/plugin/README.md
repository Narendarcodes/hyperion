# dsh-dpr-extract (DSH plugin)

Registers the `dpr_*` tools (ARCHITECTURE rev 5 §9.4). Each tool runs
`python -m hyperion_extract.cli tool <name> '<json>'` in the local sidecar via `execFile`
(no shell). The sidecar refuses a non-local database. Deterministic Python stays authoritative.

Status (4 Dec 2026): `src/sidecar.ts` is tested (`npm test`, Node >= 22.6). `src/index.ts` is
**unverified**: it is not in the pnpm workspace and has not been compiled or loaded by DSH rc.5.
To enable: add `plugins/dsh-dpr-extract/plugin` to `pnpm-workspace.yaml`, refresh the lockfile,
typecheck, and load it with `{ sidecarDir, dsn }`.
