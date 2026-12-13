# IBC social journeys

This suite exercises the public IBC production pages. Its local counterpart lives in the IBC site source under ops/social. Sync only the Python test files. Use Python 3.12 with Playwright 1.62.0.

```sh
python3 -m pip install playwright==1.62.0
python3 -m playwright install --with-deps chromium webkit
IBC_MODE=live IBC_BROWSER=chromium python3 -m unittest discover -s tests/ibc -v
IBC_MODE=live IBC_BROWSER=webkit python3 -m unittest discover -s tests/ibc -v
```

All external destinations stop at intercepted GET requests. Clipboard, native social sharing, and analytics use fixtures. Direct HTTPS navigation probes include the .com redirects and campaign URLs. Browser engines do not test installed phone apps. Use unsent drafts for those checks.

Run the server-side admin login regression separately with Node 24, npm ci and node tests/ibc-admin.mjs. Its storage and mail delivery are mocked.
