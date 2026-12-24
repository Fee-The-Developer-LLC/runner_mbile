// Loads Clerk, which also keeps the session cookie fresh while a form is open.
window.addEventListener("load", async () => {
  const status = document.getElementById("auth-status");
  try {
    await window.Clerk.load({
      ui: { ClerkUI: window.__internal_ClerkUICtor },
      signInUrl: "/sign-in",
      signUpUrl: "/sign-up",
      signInFallbackRedirectUrl: "/account",
      signUpFallbackRedirectUrl: "/account/setup",
    });
    const signIn = document.getElementById("sign-in");
    const signUp = document.getElementById("sign-up");
    const user = document.getElementById("user-button");
    if (signIn) window.Clerk.mountSignIn(signIn);
    if (signUp) window.Clerk.mountSignUp(signUp);
    if (user && window.Clerk.isSignedIn) window.Clerk.mountUserButton(user);
    status?.remove();
  } catch (error) {
    console.error(error);
    if (status) status.textContent = status.dataset.error;
  }
});
