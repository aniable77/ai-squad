-- The admin check only reads the caller's own membership row, which is protected by RLS.
-- Invoker permissions avoid unnecessary SECURITY DEFINER execution.
alter function public.combinze_is_admin() security invoker;
