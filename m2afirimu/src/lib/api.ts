const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

/** Build an API URL that targets the separately deployed M2A FIRIMU service. */
export function apiUrl(path: string): string {
  return \`\${API_BASE}\${path.startsWith('/') ? path : \`/\${path}\`}\`;
}
