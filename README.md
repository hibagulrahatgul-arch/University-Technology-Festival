# University Technology Festival · CSC336 P04

## Two VS Code terminals

Open the project root in VS Code. After installing dependencies with npm ci and setting up .env, run these commands in separate terminals starting at the project root.

1. Run `node backend/connection.js` and wait for MongoDB connected. The API returns JSON at http://localhost:5000/api/data.
2. In a new terminal run `node frontend/server.js`. Open http://localhost:5173 for the website. It builds React on startup and forwards /api requests to port 5000.

Keep both terminals open. Restart the frontend after editing React or CSS. Use Ctrl+C in each terminal to stop. The combined npm start command is optional.

Run npm ci and npm run build with Node 22.13+ or 24. Set MONGODB_URI and three distinct random secrets ADMIN_PASSWORD, STUDIO_PASSWORD, LABS_PASSWORD in the environment or local .env. Run npm start. The server serves the React build and Express API on PORT (default 3000). MongoDB must allow access to the tech_festival_p04 database and its users collection.

For local development with a downloaded MongoDB binary, use npm run local after building. Data persists in private-db. For an isolated temporary preview without MongoDB use npm run preview on port 3100. Preview changes disappear on restart.

## First start

An empty database initializes P04 with eight published events, two organizers and an administrator. Clock is January 5, 2027 at noon PKT. Festival dates are January 15–17. The first publication locks dates permanently. For an empty program use FRESH=1 on a separate empty database before first launch. Sign in as administrator, save the title and date, then use Advance Clock to initialize the clock. Subsequent changes must advance it.

## Task 2 test access

[Open the sign-in page](https://university-technology-festival.vercel.app/login) and use the email as the username. These accounts are for private grading only.

| Role | Username (email) | Password |
| --- | --- | --- |
| Administrator | admin@p04.example | `adm12345` |
| Organizer 1 | studio@p04.example | `org1231` |
| Organizer 2 | labs@p04.example | `org1232` |
| Participant | participant@p04.example | `5a41874e9c8b14ff147d` |

## Verification and deployment

Run npm test for API and policy tests. Run npm run browser with Edge installed after building. Both tests use isolated data. The MongoDB implementation stores a single versioned profile and replaces it conditionally to prevent concurrent policy violations. Intended for exam scale.

Connect the private main branch to Render using render.yaml and supply the four environment values privately. Allow the hosting service to reach MongoDB. Verify the HTTPS URL in a fresh browser, test both organizers and admin, verify event states and refresh direct routes. Submit the HTTPS address, private repository link, deployed commit ID and three test logins privately.


## Source folders

- frontend/client.jsx contains React views and Axios calls. Edit frontend/index.html and frontend/style.css here.
- frontend/build.js creates the public files served by Vercel. Run npm run build after frontend edits and commit the generated files with the source.
- backend/server.js contains the API, accounts and MongoDB connection. backend/policy.js enforces event rules.
- server.js at the root connects the hosting platform to Express. Run all npm commands from the repository root.
- npm run browser checks the UI locally. npm run verify -- https://university-technology-festival.vercel.app checks the live site with the dedicated accounts.

See [TASK2.md](TASK2.md) for the transaction model, API, tests and demonstration guide.
