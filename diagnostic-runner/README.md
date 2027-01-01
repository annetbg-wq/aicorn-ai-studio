# Headless diagnostic runner (development only)

This worker runs a dedicated local Studio frontend and backend, opens a clean
Chromium context, enters an operator prompt, and relays the existing
DiagnosticIntercept requests to the authenticated MCP process. It does not
contact an LLM provider. An MCP operator supplies actual LLM-format responses
using the existing submit/validate/continue tools. The local pipeline executes
its existing parsers, quality gates, build and preview; completion requires
the real backend ready status, promoted iframe content and ownership release.

Deployment gates:
1. The Headless diagnostic runner workflow must pass (MCP checks, Docker build,
   network-isolated browser/compile canary). Test fixtures are confined to CI.
2. Apply `supabase/migrations/20270101_headless_diagnostic_runner.sql`: the
   autonomous queue is service-role only, manual sessions retain existing access.
3. Configure a random separate >=32-character AIC_DIAGNOSTIC_RUNNER_TOKEN on the
   MCP service and the new private worker service. Never reuse MCP_BEARER_TOKEN.
   The worker needs only that token and AIC_DIAGNOSTIC_MCP_URL (HTTPS origin).
4. Redeploy MCP from `mcp-server/Dockerfile.rundea` and create a separate service
   from `diagnostic-runner/Dockerfile.rundea` (port 8788, /health). No public
   domain for the worker. Never attach host volumes or a Docker socket, inject
   Supabase credentials, or expose its local Studio ports. The container must
   have resource limits and no access to private infrastructure; browser
   requests are loopback-only. This is a trusted operator diagnostic tool,
   not a multi-tenant arbitrary code sandbox.
5. Verify MCP /health diagnosticRunnerOnline=true. Refresh the tool catalog if
   the new tool is absent; legacy cached clients can use
   pipeline_create_diagnostic_run with an explicit "headless: <prompt>" label.
   Call pipeline_start_diagnostic_run with prompt and
   mode=interactive. Poll pipeline_get_next_step, submit and validate an
   OpenAI-compatible response, continue, repeat, then inspect get_run_state.
   A stopped run stays stopped, expired leases fail rather than replay.
   Only one queued/running headless run is allowed, at most 100 steps and 20
   minutes. No personal browser, personal storage or manual console required.

The runner uses the existing local development auth bypass, restricted to its
loopback-only build, not production authentication. Results describe local
isolated Studio execution, not a public deployment or live provider test.
