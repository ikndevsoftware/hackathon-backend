/**
 * Public health routes answer with a fixed, unwrapped body so a load balancer
 * or monitor sees exactly `{"status":"ok"}` (or the documented error body)
 * instead of the project wide response envelope.
 */
export const HEALTH_PATHS = ['/health', '/ready'] as const;

export function isHealthPath(path: string): boolean {
  const normalized = path.split('?')[0] ?? path;
  return (HEALTH_PATHS as readonly string[]).includes(normalized);
}
