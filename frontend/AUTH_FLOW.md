# In-page Google login

Login opens from the current page's account dialog. A user-initiated popup uses the existing Google authorization-code/PKCE/nonce flow and the existing `/api/auth/google/callback` URL. No OAuth client settings, scopes, production secrets or database schema change is required.

The originating page stays open. A random flow ID selects a same-origin BroadcastChannel; the callback sends only a fixed result and closes its small receipt window. It never broadcasts identity tokens, session cookies, account details or saved progress. The parent independently verifies `/api/auth/session` before loading cloud progress. Focus/visibility checks cover browsers that sever `window.opener`; no global opener policy is weakened.

If popup opening is blocked or throws, the same-tab fallback carries the validated local return path. The callback returns to that page, including query and section anchor. Session storage restores the scroll position once when available. Approved return paths are published FolkPlay pages only; external, protocol-relative, API and malformed destinations are rejected. Return context uses an HttpOnly, SameSite=Lax, short-lived cookie tied to the OAuth state. A replaced popup's late callback cannot erase the new attempt's cookies.

Cancellation, authorization failures, timeout and retry remain in the originating page's account dialog. Closing the dialog cancels its pending listener and popup. Existing account/guest import, cloud revision checks and game reward rules are unchanged.

Verification: account API and popup-controller regression tests; local browser authorization fixture clearly marked LOCAL TEST ONLY; public production build and HTTP checks. The fixture lives under ignored `evidence/` and is excluded from production. Local mock authorization is not evidence of a real Google login; record any production Google flow separately.
