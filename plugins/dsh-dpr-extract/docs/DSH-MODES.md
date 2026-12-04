# B0: DSH chat modes, PTC and Fast Mode (read-only discovery)

Status: **PARTIAL.** Read-only source inspection, 2026-12-04 ~13:30 IST. Nothing configured, nothing installed, nothing run. Branch read: `upgrade/dsh-v0.2.2-rc.5` (tree sha `1021a094`, 19,040 files). Labels: [V] read in the rc.5 tree (path given), [U] unverified.

## 1. Installed version
- The pinned DSH is `dsh-v0.2.2-rc.5` (upstream commit 9c2670d3) merged on `upgrade/dsh-v0.2.2-rc.5` [R STATUS]. **The full build has never completed** (killed for memory on a 7 GB box), so "installed" means "merged source", not a running, verified install [U].

## 2. "Three chat modes": not found as one setting
No single enum of three chat modes exists in the rc.5 paths or docs read. What rc.5 does have are four **independent axes** a user or deployment can switch:

| Axis | Values | Where it is set | Evidence |
|---|---|---|---|
| Tool presentation | `native` (direct function calls) or `ptc` (`run_code` + generated SDK); `both` is rejected | per agent preset: `@deepseek-ai/dsh-tools` / `@deepseek-ai/dsh-agent-tool-presentation` `mode`, or `DSH_TOOLS_MODE` | [V] `docs/upgrade-guide/v0.2.1-alpha.1/tool-presentation-mode/guide.md`; `.agents/notes/implemented/simplification/2026-10-05-native-or-ptc-presentation.md`; `apps/cli/config/examples/ptc.yml` |
| Reasoning effort | per model; UI starts from `off`, `low`, `medium`, `high`; the model's declared `reasoningEfforts` decide what's offered | root conversation "model and reasoning" menu; model settings | [V] `packages/client/ui-settings-models/src/client/ModelReasoningEfforts.tsx` (`INITIAL_LEVELS`); `apps/web/tests/expected/declared-reasoning/pointer-menu.expected.md` |
| Plan mode | on / off (soft guidance; `/plan`, `exit_plan_mode`) | per agent, `dsh-plan-mode` package (optional) | [V] `docs/subsystems/plan.md` |
| Agent Teams | on / off | root conversation menu "Use Agent Teams" | [V] `docs/upgrade-guide/v0.2.1-rc.3/team-mode-menu/guide.md` |

**Blocked on the owner:** which three modes does the brief mean? Plausible readings [U]: (a) reasoning effort low / medium / high; (b) native / PTC / plan; (c) three labels in the desktop UI that only show in a running build. I won't guess a configuration (owner instruction 13:14 IST).

## 3. PTC (programmatic tool calling)
- Built into DSH core, not a marketplace plugin: `packages/core/tool-executor-ptc`, runtime `packages/ptc-runtime/ptc-runtime`, subsystem doc `docs/subsystems/ptc-runtime.md` [V]. There is no npm package `dsh-ptc` [V registry 404].
- In PTC mode the model gets only `run_code` and calls tools through a generated SDK inside a sandboxed Node runtime; native mode exposes each tool's schema directly [V].
- One agent uses one form only. Presets can differ within one app [V].
- Relevance for Hyperion: PTC can batch several `dpr_*` calls in one program step (fewer model round trips). Whether a small local LLM writes valid `run_code` programs reliably is **unmeasured** [U]. This goes into the A12 LLM benchmark (native vs PTC tool-call success).

## 4. Fast Mode (`dsh-fast-mode`)
- npm latest 1.7.48, MIT, `engines.dsh >=0.2.0-rc.1`, prompt-side only ("same model, half the output") [V registry].
- Semver, run locally with semver 7: `0.2.2-rc.5` does **not** satisfy `>=0.2.0-rc.1` under strict rules, and **does** with `includePrerelease` [V].
- Whether the rc.5 plugin loader checks `engines.dsh` with `includePrerelease`: **not read yet** [U]. That's the deciding fact for compatibility.
- Source not read for network calls [U].

## 5. Not done in B0 (needs a running build or more reading)
1. Latency per mode (time to first token, total) and tool-call success: needs a running rc.5 on a >= 16 GB RAM machine [blocked].
2. The plugin-loader engine check (path still to find, e.g. under `packages/core/*plugin*`) [U].
3. `dsh-fast-mode` source review for egress [U].

## 6. Recommendation (provisional, not applied)
- Hyperion's agent preset: **native** tool presentation by default (small local LLMs are more reliable with direct schemas [G]). Switch to PTC only if A12 shows a higher success rate.
- Reasoning effort: the lowest level that passes the A12 tool-call eval for routine operations; higher only when the user asks for deep analysis.
- Plan mode and Agent Teams: off for Hyperion routine work.
- Fast Mode: no install until §4 and §5 items 2-3 are verified.
