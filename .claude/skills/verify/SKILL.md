---
name: verify
description: Run the local JobNavigator smoke check and report what appeared.
---

# Verify JobNavigator

1. From `frontend`, run `npm install --no-package-lock --no-audit --no-fund`, `npm test` and `npm run build`.
2. Run `python -m http.server 4174 --bind 127.0.0.1 --directory dist`. Use a fresh Playwright CLI session at `http://127.0.0.1:4174/`. Start at the root because this server cannot reload React routes.
3. Leave the API offline. Look for Welcome to JobNavigator. Press Escape and check whether the feed still opens. Record the visible error when requests fail.
4. Report the test count, build result, welcome screen and feed state. Stop the server. This checks the frontend only. Leave accounts and integrations disconnected.
