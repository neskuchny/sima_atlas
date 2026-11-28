#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Phase R-1 — nightly pipeline forces mock LLM provider so the green-build
// stays deterministic / fast / free regardless of which providers (paid
// API keys, local claude CLI) are available in the developer's env. Real
// LLM is for interactive work in the design UI; nightly is for invariants.
process.env.ATLAS_FORCE_MOCK_LLM = '1';

const root = process.cwd();
const atlas = path.join(root, 'atlas');
const reportPath = path.join(atlas, 'nightly_report.md');

const checks = [
  ['ingestion_queue', 'node scripts/apply_ingestion_queue.mjs'],
  ['ingestion_contracts', 'node scripts/validate_ingestion_contracts.mjs'],
  ['ingestion_quality', 'node scripts/validate_ingestion_quality.mjs'],
  ['block_contracts', 'node scripts/validate_block_contracts.mjs'],
  ['no_template_placeholders', 'node scripts/validate_no_template_placeholders.mjs'],
  ['article_status_projection', 'node scripts/sync_article_status.mjs --check'],
  ['code_graph_build', 'node scripts/build_code_graph.mjs --check'],
  ['code_graph_drift', 'node scripts/validate_code_graph_vs_contracts.mjs --silent'],
  ['code_graph_extractor_selftest', 'node tests/code_graph_extractor.selftest.mjs'],
  ['code_graph_validator_selftest', 'node tests/code_graph_validator.selftest.mjs'],
  ['checks_append_endpoint_selftest', 'node tests/checks_append_endpoint.selftest.mjs'],
  ['desktop_structure_selftest', 'node tests/desktop_structure.selftest.mjs'],
  ['review_diff_selftest', 'node tests/review_diff.selftest.mjs'],
  ['openai_gemini_providers_selftest', 'node tests/openai_gemini_providers.selftest.mjs'],
  ['files_registry', 'node scripts/validate_files_registry.mjs'],
  // R-8.10 (b.core-sync) — every code file has exactly one owner, so the
  // code-graph check sees every import. 58 files had none until R-8.10.
  ['ownership', 'node scripts/validate_ownership.mjs'],
  // R-7.88 (S-12 MVP) — sweeper writes atlas/cleanup_proposals.{md,json}.
  // Proposes only — never applies. Operator reviews + decides via
  // apply_cleanup_proposal.mjs (which moves with breadcrumb, never deletes).
  ['housekeeping_sweep', 'node scripts/housekeeping_sweeper.mjs'],
  ['projects_contracts', 'node scripts/validate_projects.mjs'],
  ['subschemas_contracts', 'node scripts/validate_subschemas.mjs'],
  ['dependency_contracts', 'node scripts/validate_dependency_contracts.mjs'],
  // R-8.07 (b.core-sync) — the dependency graph has two copies read by
  // different consumers (cascade reads graph.json, the daemon and code-graph
  // drift read depends_on.md). R-8.06 put an edge into one copy only and
  // created cycles; this stayed green until now. Parity + format + cycles.
  ['dependency_graph', 'node scripts/validate_dependency_graph.mjs'],
  ['dependency_graph_selftest', 'node tests/dependency_graph.selftest.mjs'],
  ['acceptance_assertions', 'node scripts/validate_acceptance_assertions.mjs'],
  ['lifecycle_gate_selftest', 'node tests/lifecycle_gate.selftest.mjs'],
  // R-8.10 (b.acceptance-verifier-loop) — clearing a stale desync goes
  // through the gate, and never restores what the gate would not allow.
  ['desync_restore_selftest', 'node tests/desync_restore.selftest.mjs'],
  // R-8.11 (b.acceptance-verifier-loop) — KPI-6: the verifier cache never
  // serves a verdict it should not (every key part invalidates on its own).
  ['verify_cache_selftest', 'node tests/verify_cache.selftest.mjs'],
  ['migrate_v1_v2_selftest', 'node tests/migrate_v1_v2.selftest.mjs'],
  ['operator_profile_privacy_selftest', 'node tests/operator_profile_privacy.selftest.mjs'],
  ['clarify_block_selftest', 'node tests/clarify_block.selftest.mjs'],
  // R-8.06 (b.clarify) — an unresolved `[NEEDS CLARIFICATION]` marker must not
  // outlive the night unnoticed. Hard only for `done`: claiming a block is
  // finished while its own contract says a part is undecided is a dishonest
  // status. Drafting statuses stay soft by design.
  ['clarifications', 'node scripts/validate_clarifications.mjs'],
  // R-8.08 (b.clarify) — the human → model direction: trajectory in the
  // mission, the agent's declared understanding before code. The report never
  // fails the night (no evidence yet that a missing declaration precedes
  // rework); its promotion and removal conditions live in its header.
  ['block_meaning_selftest', 'node tests/block_meaning.selftest.mjs'],
  // R-8.09 (b.agent-orchestrator) — the two-phase run end to end: declare →
  // wait → confirm → implement, the canvas routes, and the autonomous loop
  // that must not promote a block after a run that only declared.
  ['frame_gate_flow_selftest', 'node tests/frame_gate_flow.selftest.mjs'],
  // R-8.10 — the loop's budget counts only what the loop spent.
  ['agent_loop_budget_selftest', 'node tests/agent_loop_budget.selftest.mjs'],
  ['meaning_report', 'node scripts/validate_meaning.mjs'],
  // R-8.12 (b.clarify) — can each contract be checked as written (Spec Kit's
  // checklist / analyze, deterministic). Report only; conditions in its header.
  ['contract_lint', 'node scripts/contract_lint.mjs'],
  // R-8.13 (b.clarify) — a contract draft is reviewed before it is written
  // (OpenSpec: both sides see the delta, then it is applied).
  ['contract_draft_review_selftest', 'node tests/contract_draft_review.selftest.mjs'],
  // R-8.14 (b.code-graph) — the code map tells the truth about the code:
  // parts cover every line, every file has a role and a purpose, every link
  // says what crosses it.
  ['atlas_map_selftest', 'node tests/atlas_map.selftest.mjs'],
  // R-8.12 (b.acceptance-verifier-loop) — judge gaps become append-only tasks.
  ['convergence_log_selftest', 'node tests/convergence_log.selftest.mjs'],
  ['atlas_selftest', 'node tests/atlas_sync.selftest.mjs'],
  ['bootstrap_layered_smoke', 'node tests/atlas_bootstrap.smoke.mjs'],
  ['llm_gateway_selftest', 'node tests/llm_gateway.selftest.mjs'],
  ['pick_template_selftest', 'node tests/pick_template.selftest.mjs'],
  ['operator_profile_selftest', 'node tests/operator_profile.selftest.mjs'],
  ['aggregate_operator_profile', 'node scripts/aggregate_operator_profile.mjs'],
  ['operator_profile_lessons_smoke', 'node tests/operator_profile_lessons.smoke.mjs'],
  ['operator_profile_inject_smoke', 'node tests/operator_profile_inject.smoke.mjs'],
  ['analyze_lessons_from_history', 'node scripts/analyze_lessons_from_history.mjs --window-days 30'],
  ['dont_use_management_selftest', 'node tests/dont_use_management.selftest.mjs'],
  ['validate_dont_use_compliance', 'node scripts/validate_dont_use_compliance.mjs'],
  ['validate_lifecycle_gates', 'node scripts/validate_lifecycle_gates.mjs'],
  ['introspect_block_ui_selftest', 'node tests/introspect_block_ui.selftest.mjs'],
  ['user_docs_smoke', 'node tests/user_docs.smoke.mjs'],
  ['screenshots_integration_selftest', 'node tests/screenshots_integration.selftest.mjs'],
  ['user_docs_drift_selftest', 'node tests/user_docs_drift.selftest.mjs'],
  ['run_state_selftest', 'node tests/run_state.selftest.mjs'],
  ['agents_live_selftest', 'node tests/agents_live.selftest.mjs'],
  ['agent_workspace_selftest', 'node tests/agent_workspace.selftest.mjs'],
  ['detect_stalled_runs', 'node scripts/run_state.mjs detect-stalled --json'],
  ['cursor_live_headless_smoke', 'node tests/cursor_live.headless.smoke.mjs'],
  ['playwright_canvas', 'node scripts/run_playwright_guarded.mjs tests/playwright/canvas_screenshots.spec.ts'],
  ['sima_design_payload_selftest', 'node tests/sima_design_payload.selftest.mjs'],
  ['atlas_blocks_api_selftest', 'node tests/atlas_blocks_api.selftest.mjs'],
  ['atlas_artifacts_api_selftest', 'node tests/atlas_artifacts_api.selftest.mjs'],
  ['atlas_runs_api_selftest', 'node tests/atlas_runs_api.selftest.mjs'],
  ['atlas_synthesis_api_selftest', 'node tests/atlas_synthesis_api.selftest.mjs'],
  ['atlas_subsystems_api_selftest', 'node tests/atlas_subsystems_api.selftest.mjs'],
  ['atlas_files_api_selftest', 'node tests/atlas_files_api.selftest.mjs'],
  ['cleanup_block_memory_selftest', 'node tests/cleanup_block_memory.selftest.mjs'],
  ['sima_watch_chats_selftest', 'node tests/sima_watch_chats.selftest.mjs'],
  ['codex_source_selftest', 'node tests/codex_source.selftest.mjs'],
  ['cursor_source_selftest', 'node tests/cursor_source.selftest.mjs'],
  ['chat_fill_accept_selftest', 'node tests/chat_fill_accept.selftest.mjs'],
  ['multi_tenant_block_routing_selftest', 'node tests/multi_tenant_block_routing.selftest.mjs'],
  ['build_sima_design_payload', 'node scripts/build_sima_design_payload.mjs'],
  ['playwright_sima_design', 'node scripts/run_playwright_guarded.mjs tests/playwright/sima_design.spec.ts'],
  ['parse_acceptance_selftest', 'node tests/parse_acceptance.selftest.mjs'],
  ['evidence_collectors_selftest', 'node tests/evidence_collectors.selftest.mjs'],
  ['llm_judge_smoke', 'node tests/llm_judge.smoke.mjs'],
  ['acceptance_verifier_e2e_smoke', 'node tests/acceptance_verifier.e2e.smoke.mjs'],
  ['seed_llm_mocks', 'node scripts/seed_llm_mocks.mjs'],
  ['llm_extraction_eval', 'node tests/llm_extraction.eval.mjs'],
  ['simulate_conversation_branches', 'node scripts/simulate_conversation_branches.mjs'],
  ['validate_cursor_hooks', 'node scripts/validate_cursor_hooks.mjs'],
  ['cursor_hooks_actions', 'node tests/cursor_hooks_actions.test.mjs'],
  ['proposals_flow_smoke', 'node tests/proposals_flow.smoke.mjs'],
  ['list_proposals_index', 'node scripts/list_proposals.mjs --write-index --json'],
  ['agent_parity_real', 'node tests/agent_parity_real.smoke.mjs'],
  ['connection_drift', 'node tests/connection_drift.smoke.mjs'],
  ['atlas_live_polling', 'node tests/atlas_live_polling.smoke.mjs'],
  ['sync_context_packs', 'node scripts/sync_context_packs.mjs'],
  ['agent_parity', 'node scripts/validate_agent_parity.mjs'],
  ['parity_matrix', 'node scripts/validate_parity_matrix.mjs'],
  ['generate_wiki', 'node scripts/generate_wiki.mjs'],
  ['render_wiki_html', 'node scripts/render_wiki_html.mjs'],
  ['generate_tz', 'node scripts/generate_tz_from_atlas.mjs'],
  ['rebuild_roadmap', 'node scripts/rebuild_atlas_roadmap.mjs'],
  // R-8.11 — KPI-2: five acceptance assertions moved off the LLM judge.
  // R-8.14: after rebuild_roadmap — it checks the generated roadmap.md, and
  // before it the step read last night's file: changing a dependency failed
  // the first nightly although the new roadmap was right.
  ['docs_generators_selftest', 'node tests/docs_generators.selftest.mjs'],
  // Acceptance verifier runs LAST among artefact-producing steps so it
  // sees the freshest wiki.html / auto_tz.md / roadmap.md when checking
  // assertions about them (b.docs A2/A4, b.core-sync A5).
  ['verify_all_acceptance', 'node scripts/verify_all_acceptance.mjs'],
  ['verify_done_blocks_still_green', 'node scripts/verify_done_blocks_still_green.mjs'],
  ['mcp_smoke_e2e', 'node scripts/mcp_smoke_e2e.mjs'],
  ['intelligence_health', 'node scripts/calc_intelligence_health.mjs'],
];

const lines = ['# Atlas Nightly Consolidation Report', '', `_Generated: ${new Date().toISOString()}_`, ''];
let failed = 0;
for (const [name, cmd] of checks){
  try {
    const out = execSync(cmd, { cwd: root, stdio: ['ignore','pipe','pipe'] }).toString().trim();
    lines.push(`- ✅ ${name}: ok`);
    if (out) lines.push(`  - output: ${out.split('\n')[0]}`);
  } catch (e) {
    failed += 1;
    const stderr = (e.stderr || '').toString().trim();
    lines.push(`- ❌ ${name}: fail`);
    if (stderr) lines.push(`  - error: ${stderr.split('\n')[0]}`);
  }
}

lines.push('');
lines.push(`Summary: ${failed===0 ? 'PASS' : 'FAIL'} (${checks.length-failed}/${checks.length})`);
fs.writeFileSync(reportPath, lines.join('\n')+'\n','utf8');
console.log(`Nightly consolidation complete: ${reportPath}`);
if (failed) process.exit(1);
