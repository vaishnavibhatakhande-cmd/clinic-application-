# Leaf Clinic

A local clinic management demo with a Next.js App Router frontend, a NestJS API and SQLite. Use fictional records only.

## Run on your computer

Install Node.js 24 with npm. Download and extract the GitHub ZIP or clone the repository. Open the project folder in a terminal and run:

```sh
npm ci
npm run build
npm start
```

On Windows you can instead double-click **Start Clinic.cmd**. The first installation requires internet access. Wait for the clinic startup message before opening http://127.0.0.1:3218 on that computer. Leave the terminal open. Press Ctrl+C to stop the server. This localhost address works only while the server is running on the same computer.

After source changes run the build again before starting. Run npm ci again when the lockfile changes. Keep the original clinic.sqlite in the project root when upgrading. A fresh checkout creates an empty clinic with starter medicines.

## Project structure

- `app/page.jsx` contains the React interface. Next.js exports the site to `out/`.
- `backend/main.ts` contains the NestJS controller and module. NestJS serves both the static frontend and API on one port.
- `backend/database.js` creates and upgrades SQLite tables. Generated files, dependencies, and local databases are ignored by Git.

## Using the clinic

1. Create the first doctor profile on first use. To add another doctor, sign out and choose **Create doctor account**. Use a different email per account. Each doctor can edit their own profile, see their own patients and prescriptions, and use the shared medicine catalogue.
2. Review Medicines and add any needed products with their strength and form.
3. Select Add patient and enter a name and age. Phone is optional.
4. Choose New prescription, select a medicine and enter the dose, frequency and duration. Use Another medicine for multiple entries. Save to the patient's history.
5. Sign out when finished. To switch doctors, sign in with the other account's email and password.

When upgrading, close the previous server before restarting. The database upgrade assigns existing patients and their prescriptions to the original doctor. Anyone with access to the local login page can register.

This local demonstration is for fictional data only. Records are stored in clinic.sqlite without database encryption. The starter catalogue contains names only. The app does not validate doses or check interactions.

After building, run `npm test` with Microsoft Edge installed to run the Playwright smoke test. It runs against an in-memory database on port 3197.
