# CSC336 · P04 · Task 2

## Run from WEB TECHNOLOGIES

Use Node 22.13+ or 24 and npm ci. The existing Atlas database is tech_festival_p04. Keep .env in the project root. Set MONGODB_URI, ADMIN_PASSWORD, STUDIO_PASSWORD and LABS_PASSWORD. The last three provision the first profile and are used by login checks. Changing them does not reset stored passwords. Set PARTICIPANT_EMAIL and PARTICIPANT_PASSWORD locally for npm run participant and the verification script. The participant command adds a missing account only. An optional JWT_SECRET must be identical across all instances. By default the application generates one random signing key per database in festival_guard. No secrets are part of the build.

1. In terminal one run **node backend/connection.js**. Check http://localhost:5000/api/data.
2. In terminal two run **node frontend/server.js**. Open http://localhost:5173. The proxy forwards API calls without cross-origin access.
3. Alternatively run **npm run build** then **npm start** for the combined server on port 3000. Use a replica set for MongoDB transactions. Use **npm run preview** with a fresh local seed for destructive demonstrations. Never advance the shared submission clock for a demo. It cannot be rewound.

## Demonstration

1. Sign in as a participant. Participant Dashboard shows division, PKT clock, confirmed workshop and team totals, waiting, remaining allowance, invitations and unread counts. Open Events, filter Open and select UT04. Request Place and inspect My Entries. Withdraw Entry, then inspect the preserved history and Notifications.
2. Use three separate browser profiles. Register two other participants. On UT03 create a named team. Invite both registered email addresses. Inspect Sent Invitations. In the other profiles open Invitations and Accept. Refresh My Teams in the captain profile. Submit Team Entry and confirm the full roster. Each participant consumes one allowance while the team uses one place.
3. Before submission or after withdrawal, invite another participant and Revoke. Send again and Decline as the recipient. Check both histories. Forming or joining another team in that competition expires competing pending invitations. Transfer Captaincy to another accepted member before leaving. Check that prior entries retain the earlier roster.
4. As the owning organizer open Manage Events, then View Entries. Inspect the original roster, status, timestamps, division and waiting position. Withdraw Entry requires a reason. Another organizer cannot inspect these records.
5. In a disposable preview create a workshop of capacity 1 with future opening and closing before festival midnight. Publish it. Advance the admin clock to opening. Fill the seat, then submit claims from A, B, C and B. View Entries should rank B, B, C, A in arrival order within each division. Withdraw the first confirmation and check the promotion time and notice. Use three other confirmations to block a claimant. A full event accepts their waiting claim. Vacancies skip blocked claims without changing their order. Release allowance to settle open events by textual code.
6. Advance the preview clock over two closing times. Pending invitations and waiting records expire at each actual boundary. Confirmed entries stay counted. Mark a notice read, sign out, sign back in and check unread counts. Test Mark All as Read.
7. Refresh /participant/teams, /participant/entries, /participant/invitations, /participant/notifications and /organizer/events/UT03/entries in the appropriate roles. After sign-out only public records are available.

## Files and interfaces

New Task 2 frontend code lives in frontend/registration.jsx and frontend/flows.js. frontend/client.jsx integrates React Router, Axios and role menus. frontend/style.css provides responsive tables, cards and badges. frontend/verify.js checks all four submission accounts. frontend/server.js and backend/connection.js support separate local servers. public files are generated. The earlier local formatting of HTML, CSS, launchers, build files and Task 1 tests is retained.

backend/server.js integrates authentication, routes and clock changes. backend/local.js starts a replica set. backend/policy.js retains P04 validation. New backend modules are auth.js (JWT and session validation), models.js, storage.js, controller.js, routes.js, teams.js, registration.js, participant.js, registration.test.js and concurrency.test.js.

All endpoints use /api. GET data supplies the role-filtered page model. GET stats/:code returns event details. Participant GET endpoints are teams, teams/:id, entries, sent, received, notices and unread. GET owned/:code returns an organizer's own event and entries. The server obtains identity from the session and signed bearer token. Existing unexpired Task 1 sessions remain usable.

| POST path | Body fields |
| --- | --- |
| create-team | code, name |
| invite | id (team), email |
| accept, decline, revoke | id (invitation) |
| leave, transfer | id (team), member for transfer |
| submit | code for either format. Server selects the full roster |
| withdraw | id (entry), reason required from owner |
| read, read-all | id (notice) for individual read only |
| clock | clock as YYYY-MM-DDTHH:mm PKT |

## Storage and concurrency

Task 1 keeps users/P04. Each write first updates festival_guard/P04 in the same MongoDB transaction, then reads a snapshot, checks roles, applies changes and commits with majority write concern. Mongoose retries transient conflicts. A second version check protects the existing profile. Rejections abort the transaction. Reads also use snapshots. The implementation loads the festival's registration records in memory per request, suitable for this small festival. Larger deployments would need scoped queries.

- teams stores code, name, captain, accepted IDs and creation time. A unique multikey index on code and members prevents duplicate membership. Locks derive from active entries.
- invitations retains sender, recipient, team, competition, outcome and timestamps. A partial unique team and recipient index applies to Pending records.
- entries retains original member snapshots, captain ID, division, team, status and all transition times. A partial unique index covers active code and roster member. The unique sequence preserves same-minute priority.
- notices stores recipients, references, action, message, PKT time and read state. Unique transition keys prevent duplicates. Sequences order equal timestamps.
- The P04 record holds durable entry and notice counters. Settlement visits only open events in ascending textual code order. Promotions only consume allowance, so an earlier skipped claim cannot become eligible later in the same pass. Closing uses the stored clock. Real time is used only for login sessions.

## Verification and delivery

Run npm test, npm run build, npm run browser and npm run flows. Browser tests require Edge. For isolated Atlas races run the following PowerShell command with permission to create and drop a temporary test database.

    $env:TEST_ATLAS='1'
    node --test backend/concurrency.test.js

Review git status and git diff. Stage only source, documentation, dependency files and generated public assets. Never stage private files. Vercel deploys the committed public build and Express handler from main.

    git add .gitignore README.md TASK2.md backend frontend package.json package-lock.json public/index.html public/style.css public/festival.js server.js
    git diff --cached --stat
    git commit -m "Implement P04 team entries, transactional waiting lists and participant notices"
    git push origin main
    git rev-parse HEAD
    npm run verify -- https://university-technology-festival.vercel.app

Check the deployment commit against main. The live test checks both open formats, public deadlines, dashboard refresh, participant views and owner access at 390px and 1280px. Send the two URLs, verified SHA and four dedicated accounts only through the private submission channel.
