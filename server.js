const http = require('node:http')
const crypto = require('node:crypto')
const {DatabaseSync} = require('node:sqlite')
const db = new DatabaseSync(process.env.CLINIC_DB || __dirname + '/clinic.sqlite')
const query = sql => db.prepare(sql)
const schema = `
 CREATE TABLE IF NOT EXISTS doctor(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE COLLATE NOCASE,specialty TEXT,salt TEXT,hash BLOB);
 CREATE TABLE IF NOT EXISTS patients(id INTEGER PRIMARY KEY,name TEXT,age INTEGER,phone TEXT,doctor_id INTEGER NOT NULL REFERENCES doctor(id));
`
// Preserve patient IDs because prescriptions reference them.
if(query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='patients'").get()
   && !query('PRAGMA table_info(patients)').all().some(c=>c.name==='doctor_id')){
 db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE')
 try{
  db.exec(`
   ALTER TABLE doctor RENAME TO original_doctor;
   CREATE TEMP TABLE original_patients AS SELECT * FROM patients;
   DROP TABLE patients;
   ${schema}
   INSERT INTO doctor SELECT * FROM original_doctor;
   INSERT INTO patients SELECT id,name,age,phone,1 FROM original_patients;
   DROP TABLE original_doctor;
   DROP TABLE original_patients;
  `)
  if(query('PRAGMA foreign_key_check').get())throw new Error('Cannot migrate unlinked records')
  db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');throw error}
}
db.exec(`
 PRAGMA foreign_keys=ON;
 ${schema}
 CREATE INDEX IF NOT EXISTS patient_owner ON patients(doctor_id);
 CREATE TABLE IF NOT EXISTS medicines(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE);
 CREATE TABLE IF NOT EXISTS prescriptions(id INTEGER PRIMARY KEY,patient INTEGER REFERENCES patients(id),created TEXT,items TEXT);
 INSERT OR IGNORE INTO medicines(name) VALUES ('Dolo'),('Sinarest'),('Cetirizine'),('ORS'),('Ibuprofen');
`)
const sessions = new Map()
const port = Number(process.env.PORT || 3218)
const check = (ok,message='Check the entered details.') => {if(!ok) throw new Error(message)}
http.createServer(async (req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Frame-Options','DENY')
 const send = data=>{res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(data))}
 try {
  check(['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))
  if(req.url==='/' && req.method==='GET'){
   res.setHeader('Content-Type','text/html; charset=utf-8')
   return res.end(require('node:fs').readFileSync(__dirname+'/index.html'))
  }
  check(req.method==='POST' && req.headers['content-type']==='application/json')
  check(!req.headers.origin || req.headers.origin==='http://'+req.headers.host)
  let raw=''
  req.setEncoding('utf8')
  for await(const chunk of req){raw+=chunk;check(raw.length<50000)}
  const b=JSON.parse(raw)
  const field=(value,required=true)=>{
   check(typeof value==='string' && value.length<=150 && (!required || value.trim()))
   return value.trim()
  }
  const token=req.headers.cookie?.match(/(?:^|; )clinic=([a-f0-9]+)/)?.[1]
  const session=sessions.get(token)
  const active=session?.expires>Date.now()
  const owner=session?.doctorId
  if(req.url==='/state' && !active)return send({setup:!query('SELECT 1 FROM doctor LIMIT 1').get()})
  if(req.url==='/logout'){sessions.delete(token);return send({})}
  if(req.url==='/setup'||req.url==='/login'){
   const email=field(b.email).toLowerCase()
   check(typeof b.password==='string' && b.password.length>=8 && b.password.length<=256,'Use 8–256 characters for the password.')
   const doctor=query('SELECT id,salt,hash FROM doctor WHERE email=?').get(email)
   const salt=doctor?.salt || crypto.randomBytes(16).toString('hex')
   const hash=crypto.scryptSync(b.password,salt,64)
   let doctorId=doctor?.id
   if(req.url==='/setup'){
    check(!doctor,'Email already registered. Sign in instead.')
    doctorId=query('INSERT INTO doctor(name,email,specialty,salt,hash) VALUES(?,?,?,?,?)').run(field(b.name),email,field(b.specialty,false),salt,hash).lastInsertRowid
   }else check(doctor && crypto.timingSafeEqual(hash,doctor.hash),'Incorrect email or password.')
   const key=crypto.randomBytes(32).toString('hex')
   sessions.delete(token)
   sessions.set(key,{doctorId,expires:Date.now()+8*3600000})
   res.setHeader('Set-Cookie','clinic='+key+'; HttpOnly; SameSite=Strict; Path=/')
   return send({})
  }
  check(active,'Session expired. Reload to sign in.')
  if(req.url!=='/state')check(b.doctorId===owner,'Account changed. Reload the page.')
  switch(req.url){
   case '/profile': query('UPDATE doctor SET name=?,specialty=?,email=? WHERE id=?').run(field(b.name),field(b.specialty,false),field(b.email).toLowerCase(),owner);break
   case '/patient':
    check(typeof b.name==='string' && /^[\p{L}\p{M} .?'-]+$/u.test(b.name) && /\p{L}/u.test(b.name),'Enter a name with letters and no numbers.')
    check(typeof b.age==='string' && /^\d{1,3}$/.test(b.age) && +b.age<=100,'Enter a whole number from 0 to 100.')
    check(typeof b.phone==='string' && (!b.phone || /^\d{10}$/.test(b.phone)),'Enter exactly 10 digits or leave phone blank.')
    return send({id:query('INSERT INTO patients(name,age,phone,doctor_id) VALUES(?,?,?,?)').run(field(b.name),+b.age,field(b.phone,false),owner).lastInsertRowid})
   case '/medicine':
    check(query('INSERT OR IGNORE INTO medicines(name) VALUES(?)').run(field(b.name)).changes,'Medicine already exists.')
    break
   case '/prescribe':{
    check(query('SELECT id FROM patients WHERE id=? AND doctor_id=?').get(b.patient,owner))
    check(Array.isArray(b.items)&&b.items.length)
    const items=b.items.map(i=>{
     const med=query('SELECT name FROM medicines WHERE id=?').get(i.id)
     check(med)
     return [med.name,field(i.dose),field(i.frequency),field(i.duration),field(i.notes,false)]
    })
    query('INSERT INTO prescriptions(patient,created,items) VALUES(?,?,?)').run(b.patient,new Date().toISOString(),JSON.stringify(items))
    break
   }
   case '/state':return send({
    doctor:query('SELECT id,name,email,specialty FROM doctor WHERE id=?').get(owner),
    patients:query('SELECT * FROM patients WHERE doctor_id=? ORDER BY id DESC').all(owner),
    medicines:query('SELECT * FROM medicines ORDER BY name').all(),
    rx:query('SELECT r.* FROM prescriptions r JOIN patients p ON p.id=r.patient WHERE p.doctor_id=? ORDER BY r.id DESC').all(owner)
   })
   default:check(false)
  }
  send({})
 }catch(e){res.statusCode=400;send({error:e.message.includes('UNIQUE constraint failed: doctor.email')?'Email already registered.':e.constructor===Error && !e.code?e.message:'Unable to save. Check the details.'})}
}).listen(port,'127.0.0.1',()=>console.log('Clinic running at http://127.0.0.1:'+port))
