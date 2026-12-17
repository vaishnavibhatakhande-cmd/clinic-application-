const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(
  process.env.CLINIC_DB || __dirname + "/../clinic.sqlite",
);
const query = (sql) => db.prepare(sql);
const schema = `
 CREATE TABLE IF NOT EXISTS doctor(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE COLLATE NOCASE,specialty TEXT,salt TEXT,hash BLOB);
 CREATE TABLE IF NOT EXISTS patients(id INTEGER PRIMARY KEY,name TEXT,age INTEGER,phone TEXT,doctor_id INTEGER NOT NULL REFERENCES doctor(id));
`;
// Preserve patient IDs because prescriptions reference them.
if (
  query(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='patients'",
  ).get() &&
  !query("PRAGMA table_info(patients)")
    .all()
    .some((c) => c.name === "doctor_id")
) {
  db.exec("PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE");
  try {
    db.exec(`
   ALTER TABLE doctor RENAME TO original_doctor;
   CREATE TEMP TABLE original_patients AS SELECT * FROM patients;
   DROP TABLE patients;
   ${schema}
   INSERT INTO doctor SELECT * FROM original_doctor;
   INSERT INTO patients SELECT id,name,age,phone,1 FROM original_patients;
   DROP TABLE original_doctor;
   DROP TABLE original_patients;
  `);
    if (query("PRAGMA foreign_key_check").get())
      throw new Error("Cannot migrate unlinked records");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
db.exec(`
 PRAGMA foreign_keys=ON;
 ${schema}
 CREATE INDEX IF NOT EXISTS patient_owner ON patients(doctor_id);
 CREATE TABLE IF NOT EXISTS medicines(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE);
 CREATE TABLE IF NOT EXISTS prescriptions(id INTEGER PRIMARY KEY,patient INTEGER REFERENCES patients(id),created TEXT,items TEXT);
 INSERT OR IGNORE INTO medicines(name) VALUES ('Dolo'),('Sinarest'),('Cetirizine'),('ORS'),('Ibuprofen');
`);
module.exports = query;
