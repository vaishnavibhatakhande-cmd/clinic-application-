# Leaf Clinic

Requires Node.js 24. No package installation is required to run the app.

Double-click Start Clinic.cmd and open http://127.0.0.1:3218 in a browser. Keep the console open. Press Ctrl+C in that window to stop the server.

1. Create the single doctor account on first use. Use Profile to update the doctor's details.
2. Review Medicines and add any needed products with their strength and form.
3. Select Add patient and enter a name and age. Phone is optional.
4. Choose New prescription, select a medicine and enter the dose, frequency and duration. Use Another medicine for multiple entries. Save to the patient's history.
5. Sign out when finished. Use the same email and password next time.

This local demonstration is for fictional data only. Records are stored in clinic.sqlite without database encryption. The starter catalogue contains names only. The app does not validate doses or check interactions.

The optional smoke.cjs test requires Playwright and Edge. It runs against an in-memory database on port 3197.
