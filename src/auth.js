import { createClerkClient } from "@clerk/backend";

// Returns { state: "unavailable" | "signed-out" | "signed-in" | "redirect", userId?, headers? }.
export async function authenticate(request, env, domain) {
  const publishableKey = env?.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const secretKey = env?.CLERK_SECRET_KEY;
  if (!publishableKey || !secretKey) return { state: "unavailable" };
  const url = new URL(request.url);
  const authorizedParties = [`https://${domain}`];
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") authorizedParties.push(url.origin);
  try {
    const result = await createClerkClient({ publishableKey, secretKey }).authenticateRequest(request, {
      authorizedParties,
      ...(env.CLERK_JWT_KEY ? { jwtKey: env.CLERK_JWT_KEY } : {}),
    });
    // Clerk refreshes an expired session by redirecting through its handshake.
    if (result.headers.get("location")) return { state: "redirect", headers: result.headers };
    if (!result.isAuthenticated) return { state: "signed-out", headers: result.headers };
    return { state: "signed-in", userId: result.toAuth().userId, headers: result.headers };
  } catch (error) {
    console.error(JSON.stringify({ event: "auth_failed", error: String(error?.message || error) }));
    return { state: "unavailable" };
  }
}

export function clerkBrowser(env) {
  const publishableKey = env?.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey) return null;
  try {
    const host = atob(publishableKey.split("_")[2]).replace(/\$$/, "");
    return /^[a-z0-9.-]+$/i.test(host) ? { publishableKey, host } : null;
  } catch {
    return null;
  }
}
