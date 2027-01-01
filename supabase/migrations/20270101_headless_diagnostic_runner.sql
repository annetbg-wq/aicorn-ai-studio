-- Private queued diagnostic runs, without changing access to existing manual runs.
BEGIN;
DROP POLICY IF EXISTS diagnostic_runs_rw_authenticated ON public.diagnostic_runs;
CREATE POLICY diagnostic_runs_rw_authenticated ON public.diagnostic_runs
  FOR ALL TO authenticated
  USING (coalesce(metadata->>'execution', '') <> 'rundea-headless')
  WITH CHECK (coalesce(metadata->>'execution', '') <> 'rundea-headless');

DROP POLICY IF EXISTS diagnostic_run_steps_rw_authenticated ON public.diagnostic_run_steps;
CREATE POLICY diagnostic_run_steps_rw_authenticated ON public.diagnostic_run_steps
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.diagnostic_runs r
      WHERE r.id = run_id AND coalesce(r.metadata->>'execution', '') <> 'rundea-headless'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.diagnostic_runs r
      WHERE r.id = run_id AND coalesce(r.metadata->>'execution', '') <> 'rundea-headless'));

CREATE UNIQUE INDEX IF NOT EXISTS diagnostic_runner_single_active
  ON public.diagnostic_runs ((metadata->>'execution'))
  WHERE metadata->>'execution' = 'rundea-headless' AND status IN ('created','running');

CREATE OR REPLACE FUNCTION public.diagnostic_runner_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.diagnostic_runner_ready() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.diagnostic_runner_ready() TO service_role;

CREATE OR REPLACE FUNCTION public.diagnostic_runner_register_step(
  p_run_id uuid, p_lease uuid, p_step_id uuid, p_name text, p_endpoint text, p_body jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE next_index int;
BEGIN
  PERFORM 1 FROM public.diagnostic_runs WHERE id = p_run_id
    AND status = 'running' AND metadata->>'execution' = 'rundea-headless'
    AND metadata->>'lease' = p_lease::text FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.diagnostic_run_steps WHERE id = p_step_id AND run_id = p_run_id)
    THEN RETURN p_step_id; END IF;
  SELECT coalesce(max(step_index)+1, 0) INTO next_index
    FROM public.diagnostic_run_steps WHERE run_id = p_run_id;
  IF next_index >= 100 THEN RETURN NULL; END IF;
  INSERT INTO public.diagnostic_run_steps
    (id, run_id, step_index, step_name, status, request_endpoint, request_headers, request_body)
  VALUES (p_step_id, p_run_id, next_index, p_name, 'pending', p_endpoint, '{}'::jsonb, p_body);
  RETURN p_step_id;
END $$;
REVOKE ALL ON FUNCTION public.diagnostic_runner_register_step(uuid, uuid, uuid, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.diagnostic_runner_register_step(uuid, uuid, uuid, text, text, jsonb)
  TO service_role;
COMMIT;
