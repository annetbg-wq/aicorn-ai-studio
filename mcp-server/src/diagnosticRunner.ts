import express from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { supabaseAdmin } from './lib/supabase.js';

export const EXECUTION = 'rundea-headless';
const now = () => new Date().toISOString();
const uuid = z.string().uuid();
const leaseSchema = z.object({ runId: uuid, lease: uuid }).strict();
const stepSchema = leaseSchema.extend({
  stepId: uuid, stepName: z.string().min(1).max(160),
  endpoint: z.string().max(2048), body: z.unknown(),
}).strict();
const finishSchema = leaseSchema.extend({
  status: z.enum(['completed', 'failed']),
  proof: z.object({
    buildId: z.string().regex(/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|rev_[0-9]{1,20}_[a-z0-9]{1,32})$/i), backendStatus: z.literal('ready'),
    rootChildCount: z.number().int().positive(), textLength: z.number().int().nonnegative(),
    ownershipReleased: z.literal(true),
  }).strict().optional(),
  reason: z.enum(['timeout', 'browser_failed', 'compile_failed', 'quality_blocked', 'runner_interrupted']).optional(),
}).strict();

let lastPoll = 0;
export function runnerConfigured(): boolean {
  return (process.env.AIC_DIAGNOSTIC_RUNNER_TOKEN?.length ?? 0) >= 32;
}
export function runnerOnline(): boolean {
  return runnerConfigured() && Date.now() - lastPoll < 90_000;
}
export function authorizedRunner(header: string | undefined, secret = process.env.AIC_DIAGNOSTIC_RUNNER_TOKEN): boolean {
  if (!secret || secret.length < 32 || !header?.startsWith('Bearer ')) return false;
  const lhs = Buffer.from(header.slice(7)); const rhs = Buffer.from(secret);
  return lhs.length === rhs.length && timingSafeEqual(lhs, rhs);
}

export async function runnerSchemaReady(): Promise<boolean> {
  const { data, error } = await supabaseAdmin().rpc('diagnostic_runner_ready');
  return !error && data === true;
}

async function leasedRun(runId: string, lease: string) {
  const { data, error } = await supabaseAdmin().from('diagnostic_runs').select('*')
    .eq('id', runId).eq('metadata->>execution', EXECUTION)
    .eq('metadata->>lease', lease).maybeSingle();
  if (error) throw error;
  return data;
}

async function expireRuns() {
  const db = supabaseAdmin();
  const stale = new Date(Date.now() - 90_000).toISOString();
  const queued = new Date(Date.now() - 5 * 60_000).toISOString();
  for (const [status, cutoff] of [['running', stale], ['created', queued]]) {
    const { error } = await db.from('diagnostic_runs')
      .update({ status: 'failed', updated_at: now() })
      .eq('metadata->>execution', EXECUTION).eq('status', status).lt('updated_at', cutoff);
    if (error) throw error;
  }
}

export function diagnosticRunnerRouter(): express.Router {
  const router = express.Router();
  router.use((req, res, next) => {
    if (!authorizedRunner(req.get('authorization'))) { res.status(401).json({ error: 'Unauthorized runner' }); return; }
    next();
  });
  const handle = (fn: (req: express.Request, res: express.Response) => Promise<void>): express.RequestHandler =>
    (req, res) => { void fn(req, res).catch(() => { if (!res.headersSent) res.status(503).json({ error: 'Diagnostic runner storage unavailable' }); }); };
  router.post('/claim', handle(async (_req, res) => {
    if (!await runnerSchemaReady()) { res.status(503).json({ error: 'Runner schema unavailable' }); return; }
    await expireRuns();
    lastPoll = Date.now();
    const db = supabaseAdmin();
    const { data: candidate, error } = await db.from('diagnostic_runs').select('id,metadata')
      .eq('metadata->>execution', EXECUTION).eq('status', 'created').order('created_at').limit(1).maybeSingle();
    if (error) throw error;
    if (!candidate) { res.json({ job: null }); return; }
    const lease = randomUUID();
    const { data: claimed, error: claimError } = await db.from('diagnostic_runs')
      .update({ status: 'running', updated_at: now(), metadata: { ...candidate.metadata, lease } })
      .eq('id', candidate.id).eq('status', 'created').select('id,metadata').maybeSingle();
    if (claimError) throw claimError;
    res.json({ job: claimed ? { runId: claimed.id, lease, prompt: claimed.metadata.prompt } : null });
  }));
  router.post('/heartbeat', handle(async (req, res) => {
    const input = leaseSchema.safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: 'Invalid lease request' }); return; }
    const { runId, lease } = input.data;
    const run = await leasedRun(runId, lease);
    if (!run) { res.status(404).json({ error: 'Unknown run lease' }); return; }
    if (run.status !== 'running') { res.json({ status: run.status }); return; }
    const { data, error } = await supabaseAdmin().from('diagnostic_runs').update({ updated_at: now() })
      .eq('id', runId).eq('metadata->>lease', lease).eq('status', 'running').select('status').maybeSingle();
    if (error) throw error;
    lastPoll = Date.now();
    res.json({ status: data?.status ?? 'stopped' });
  }));
  router.post('/step', handle(async (req, res) => {
    const input = stepSchema.safeParse(req.body);
    if (!input.success || input.data.body === undefined) { res.status(400).json({ error: 'Invalid step request' }); return; }
    const { runId, lease, stepId, stepName, endpoint, body } = input.data;
    // Only the database function assigns the index, under a row lock.
    // No provider headers or credentials are accepted from a runner.
    const { data, error } = await supabaseAdmin().rpc('diagnostic_runner_register_step', {
      p_run_id: runId, p_lease: lease, p_step_id: stepId, p_name: stepName,
      p_endpoint: endpoint, p_body: body,
    });
    if (error) throw error;
    if (!data) { res.status(409).json({ error: 'Inactive lease or step limit' }); return; }
    res.json({ stepId: data });
  }));
  router.post('/state', handle(async (req, res) => {
    const input = leaseSchema.extend({ stepId: uuid }).strict().safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: 'Invalid state request' }); return; }
    const { runId, lease, stepId } = input.data;
    const run = await leasedRun(runId, lease);
    if (!run) { res.status(404).json({ error: 'Unknown run lease' }); return; }
    if (run.status !== 'running') { res.json({ status: run.status }); return; }
    const { data, error } = await supabaseAdmin().from('diagnostic_run_steps')
      .select('status,resolved_result').eq('run_id', runId).eq('id', stepId).maybeSingle();
    if (error) throw error;
    if (!data) { res.status(404).json({ error: 'Unknown step' }); return; }
    res.json({ status: run.status, stepStatus: data.status,
      ...(data.status === 'resolved' ? { result: data.resolved_result } : {}) });
  }));
  router.post('/finish', handle(async (req, res) => {
    const input = finishSchema.safeParse(req.body);
    if (!input.success || (input.data.status === 'completed' && !input.data.proof)) {
      res.status(400).json({ error: 'Invalid terminal result' }); return;
    }
    const { runId, lease, status, proof, reason } = input.data;
    const run = await leasedRun(runId, lease);
    if (!run) { res.status(404).json({ error: 'Unknown run lease' }); return; }
    const { lease: _lease, ...metadata } = run.metadata;
    const { data, error } = await supabaseAdmin().from('diagnostic_runs')
      .update({ status, updated_at: now(), metadata: { ...metadata, ...(proof ? { proof } : {}), ...(reason ? { reason } : {}) } })
      .eq('id', runId).eq('metadata->>lease', lease).eq('status', 'running').select('status').maybeSingle();
    if (error) throw error;
    res.json({ status: data?.status ?? run.status });
  }));
  return router;
}
