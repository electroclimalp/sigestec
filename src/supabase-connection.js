const CONNECTION_KEY = 'connection';
export const DEFAULT_SUPABASE_CONFIG = Object.freeze({ supabaseUrl: 'https://kzjbgspoqljwvibvviaf.supabase.co', supabaseAnonKey: 'sb_publishable_9-UMbUoHJGjAe7CJ1ET3xA_FPVj6lXc' });
// Cambio 188: ID de cliente de Google (público, no es secreto) y direcciones donde se usa el ingreso directo con Google.
// En esas direcciones la pantalla de Google muestra SIGESTEC / sigestec.electroclima.ar en vez de la dirección de Supabase.
// Vacío = se usa el ingreso de siempre (pasando por Supabase).
export const GOOGLE_CLIENT_ID = '435853795075-55m1mhgdrvjbe7v9o0vrv1n1bioor5o7.apps.googleusercontent.com';
export const GOOGLE_DIRECT_ORIGINS = Object.freeze(['https://sigestec.electroclima.ar', 'http://localhost:8000']);

export function normalizeSupabaseConfig(url, anonKey) {
  const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
  const cleanKey = String(anonKey || '').trim();
  if (!cleanUrl || !cleanKey) throw new Error('Completá la URL del proyecto y la clave pública (anon/publishable).');
  let parsed;
  try { parsed = new URL(cleanUrl); } catch { throw new Error('La URL del proyecto no tiene un formato válido.'); }
  const localHost = ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(localHost && parsed.protocol === 'http:')) {
    throw new Error('Por seguridad, Supabase debe utilizar HTTPS.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('La URL debe ser la dirección base del proyecto, sin usuario, contraseña, parámetros ni fragmentos.');
  }
  return { supabaseUrl: cleanUrl, supabaseAnonKey: cleanKey };
}

export async function testSupabaseConnection(config) {
  const normalized = normalizeSupabaseConfig(config?.supabaseUrl, config?.supabaseAnonKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${normalized.supabaseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: normalized.supabaseAnonKey },
      signal: controller.signal
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error('Supabase respondió, pero rechazó la clave. Revisá que sea la clave pública correcta.');
      throw new Error(`Supabase respondió con el código HTTP ${response.status}. Revisá la URL y el estado del proyecto.`);
    }
    return { ok: true, checkedAt: new Date().toISOString() };
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('La conexión tardó más de 10 segundos. Revisá Internet y el estado del proyecto.');
    if (error instanceof TypeError) throw new Error('No se pudo establecer conexión. Revisá la URL, Internet y la configuración de acceso del proyecto.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
