// Ends a student's Keycloak session, not just NUHire's. Without it, Log out
// left the Keycloak SSO cookie in place, so on a shared lab computer the next
// person to press "Continue with school login" was signed straight in as the
// previous one.
//
// The refresh token is the one Keycloak issued at login (kept in the NUHire
// session by the callback). Posting it with the client's credentials to the
// realm's logout endpoint ends that Keycloak session server side, so the
// browser needs no redirect and no "Do you want to log out?" page.

const TIMEOUT_MS = 3000;

export async function endKeycloakSession(refreshToken: string | undefined): Promise<boolean> {
  const base = process.env.KEYCLOAK_URL;
  const realm = process.env.KEYCLOAK_REALM;
  const clientId = process.env.KEYCLOAK_CLIENT_ID;
  const clientSecret = process.env.KEYCLOAK_CLIENT_SECRET;
  if (!refreshToken || !base || !realm || !clientId) return false;

  const body = new URLSearchParams({ client_id: clientId, refresh_token: refreshToken });
  if (clientSecret) body.set('client_secret', clientSecret);

  try {
    const response = await fetch(`${base}/realms/${realm}/protocol/openid-connect/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`Keycloak logout answered ${response.status}`);
      return false;
    }
    return true;
  } catch (err) {
    // Best effort: a Keycloak outage must not stop someone logging out of NUHire.
    console.error('Keycloak logout failed:', err);
    return false;
  }
}
