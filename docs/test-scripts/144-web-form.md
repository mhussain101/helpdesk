# #144 Web form: a request made while email is down
Release: R3 · Requirements: WEB-01, baseline §1g, §1k

The rest of the web form is in `area-13-web-form.md`. This case can't be brought about by hand, so it isn't in the owner's test pack: a browser test
checks what the page says, and an integration test that the daily job sends the link once email works again.

## TC-144-04 — When email is down, the request is kept
Type: Playwright
Playwright: a web form request made while email is down is kept, and its sender is told the link comes later

Preconditions: A verified workspace whose emails the mail service refuses. By hand this can't be brought about, so skip the
case: the browser test checks it.

Steps:
1. Signed out, open the web form, fill it in, tick "I'm not a robot" and click "Send request".

Expected: After a few seconds, "Check your email to send your request" with "Our email isn't working right now, so your
link to <the address> may take a day or so to arrive. We've kept your request: you don't need to send it again."
