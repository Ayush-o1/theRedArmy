// Who is logged in. The session itself is an httpOnly cookie this code cannot
// read; /api/auth/me tells us the user and hands over the CSRF token.
import { get, post, setCsrfToken } from './api.js';

let currentUser = null;

export function user() {
  return currentUser;
}

// /auth/session answers 200 whether or not anyone is logged in, so a
// first-time visitor's page load does not log a failed request.
export async function restoreSession() {
  try {
    const data = await get('/auth/session');
    if (data.user) setSession(data);
    else currentUser = null;
  } catch {
    currentUser = null;
  }
  return currentUser;
}

export function setSession({ user: u, csrfToken }) {
  currentUser = u;
  setCsrfToken(csrfToken);
}

export async function logout() {
  await post('/auth/logout').catch(() => {});
  currentUser = null;
  setCsrfToken(null);
}
