# Digital Marketing OS sales-page waitlist

Development preview only. The existing page, map, language controls and prices are preserved.
Run node --test tests/dmo-waitlist.test.mjs locally.
The preview uses only the existing test backend and validates the exact API page path,
EUR 999/1999 prices, exact 5 February 2027 Tallinn cutoff and consent version. The public domain makes no API requests.
The waitlist remains closed unless the backend enables new joins explicitly.
Name and email, required privacy consent and separate optional launch notifications
match the staging backend. Confirmation, opt-out and deletion require explicit action.
Existing links remain usable after the signup cutoff when the API permits actions.
Deletion removes the early-price claim; opting out of updates does not.
No payment is taken at signup. Do not enable public signup or production routing
until separate rollout approval and end-to-end testing.

Reconciled with the current public sales page, including Liitu kohe / Join now and the email enquiry fallback. Production origins make no API calls and retain the real enquiry CTA; isolated previews hide that CTA and show the test-only form. The exact cutoff is required for new joins; existing verified actions remain independent of signup cutoff. This PR remains preview only.
