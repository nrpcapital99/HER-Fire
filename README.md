# her FIRE client sharing

The planner is based on the supplied 4 December 2026 HTML. Its calculation engine and report sections are retained. The suite connects the original planner's save format to Firestore and uses a sandboxed iframe for the report and planner.

## Run

Use Node.js 22.12+ or a compatible newer version.

```sh
npm ci
npm run dev
npm run build
```

Without a Firebase configuration, the local demo uses browser storage and does not share records with other devices. Use synthetic records in demo mode.

## Existing Firebase project

The repository targets `fire-3849f`. Copy `.env.example` to `.env.local` and use the project's Firebase web configuration. Enable the existing advisor sign-in provider and Anonymous Auth. Anonymous Auth gives link holders a Firebase session without an OTP or a login screen. Admin users need `role: "admin"` in their existing `users/{email}` record.

Build before publishing. Validate against a separate Firebase test project or emulator using two browsers, then publish Hosting and Firestore rules together:

```sh
npm run build
firebase deploy --only firestore:rules,hosting --project fire-3849f
```

## Invitations

The bulk panel queues messages in `invitationMail`. The Google Apps Script worker sends them using MailApp. This keeps Hosting, Firestore, and authentication on Spark. The dedicated collection is separate from the Firebase Trigger Email extension's `mail` collection.

1. Sign in to Apps Script as the her Capital mailbox that should send invitations. The account must have IAM permission to read and update documents in `fire-3849f` (Cloud Datastore User or an existing equivalent role).
2. At script.google.com, create a project. Enable display of the `appsscript.json` manifest in Project Settings. Copy `apps-script/appsscript.json` into the manifest and `apps-script/Invitations.gs` into a script file.
3. In the Firebase web build, set `VITE_INVITATION_ORIGIN=https://fire-3849f.web.app`. If using a different public domain, update this setting and the script's `INVITATION_ORIGIN` together.
4. Run `installInvitationTrigger` once in the Apps Script editor and authorize the Firestore and MailApp scopes. It checks Firestore access and installs one five-minute polling trigger. Keep this script private. It does not need a web app deployment.
5. In the app, create a single test invitation for an internal mailbox and use Send. Confirm the email arrives and the row says Sent. The status means MailApp accepted the email. Messages stay queued when the daily quota is exhausted. If a send result cannot be recorded, the row becomes Delivery unconfirmed and requires checking the sender's records before a resend.

## Link behavior

New individual links are backed by the saved client record. The newest saved plan loads when the recipient or advisor opens the record. An edit that would overwrite a more recent save is rejected and prompts the user to reopen the plan. Existing snapshot-based links retain their snapshot behavior.

The app reserves one allowance when the client requests the built-in PDF, before opening the browser print dialog. The browser does not report whether the dialog saved a PDF or was cancelled. Export quotas apply to the built-in report and do not prevent screenshots or independent copies.

The bulk panel accepts CSV and XLSX files, with up to 200 distinct email addresses in an upload. Generating links creates a new blank financial plan per recipient even when an email exists in another batch. An admin can send unsent invites after review, retry failed invites, and revoke links individually or by batch. A personal link remains a bearer credential until it expires or is revoked.

## Pre-deployment verification

Check a populated December 4 report against the source and print it to confirm page breaks, cover, logos and chart sizing. Exercise expiry, revocation, a zero allowance, concurrent PDF requests, cross-client isolation, and save conflicts with Firebase. Use a test recipient to confirm MailApp acceptance and retry.

