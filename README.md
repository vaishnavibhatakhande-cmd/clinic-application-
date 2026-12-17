# Leaf Clinic

Requires Node.js 24. No package installation is required to run the app.

Double-click Start Clinic.cmd and open http://127.0.0.1:3218 in a browser. Keep the console open. Press Ctrl+C in that window to stop the server.

1. Create the first doctor profile on first use. To add another doctor, sign out and choose **Create doctor account**. Use a different email per account. Each doctor can edit their own profile, see their own patients and prescriptions, and use the shared medicine catalogue.
2. Review Medicines and add any needed products with their strength and form.
3. Select Add patient and enter a name and age. Phone is optional.
4. Choose New prescription, select a medicine and enter the dose, frequency and duration. Use Another medicine for multiple entries. Save to the patient's history.
5. Sign out when finished. To switch doctors, sign in with the other account's email and password.

When upgrading, close the previous server before restarting. The database upgrade assigns existing patients and their prescriptions to the original doctor. Anyone with access to the local login page can register.

This local demonstration is for fictional data only. Records are stored in clinic.sqlite without database encryption. The starter catalogue contains names only. The app does not validate doses or check interactions.

The optional smoke.cjs test requires Playwright and Edge. It runs against an in-memory database on port 3197.
