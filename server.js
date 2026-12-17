const http = require('node:http')
const crypto = require('node:crypto')
const {DatabaseSync} = require('node:sqlite')
const db = new DatabaseSync(process.env.CLINIC_DB || __dirname + '/clinic.sqlite')
db.exec(`
 CREATE TABLE IF NOT EXISTS doctor(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT,email TEXT,specialty TEXT,salt TEXT,hash BLOB);
 CREATE TABLE IF NOT EXISTS patients(id INTEGER PRIMARY KEY,name TEXT,age INTEGER,phone TEXT);
 CREATE TABLE IF NOT EXISTS medicines(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE);
 CREATE TABLE IF NOT EXISTS prescriptions(id INTEGER PRIMARY KEY,patient INTEGER REFERENCES patients(id),created TEXT,items TEXT);
 INSERT OR IGNORE INTO medicines(name) VALUES ('Dolo'),('Sinarest'),('Cetirizine'),('ORS'),('Ibuprofen');
`)
const query = sql => db.prepare(sql)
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
  let doctor=query('SELECT * FROM doctor').get()
  const token=req.headers.cookie?.match(/(?:^|; )clinic=([a-f0-9]+)/)?.[1]
  const active=sessions.get(token)>Date.now()
  if(req.url==='/state' && !active)return send({setup:!doctor})
  if(req.url==='/logout'){sessions.delete(token);return send({})}
  if(req.url==='/setup'||req.url==='/login'){
   const email=field(b.email).toLowerCase()
   check(typeof b.password==='string' && b.password.length>=8 && b.password.length<=256,'Use 8–256 characters for the password.')
   const salt=doctor?.salt || crypto.randomBytes(16).toString('hex')
   const hash=crypto.scryptSync(b.password,salt,64)
   if(req.url==='/setup'){
    check(!doctor,'Profile exists. Reload to sign in.')
    query('INSERT INTO doctor VALUES(1,?,?,?,?,?)').run(field(b.name),email,field(b.specialty,false),salt,hash)
   }else check(doctor && email===doctor.email && crypto.timingSafeEqual(hash,doctor.hash),'Incorrect email or password.')
   const key=crypto.randomBytes(32).toString('hex')
   sessions.set(key,Date.now()+8*3600000)
   res.setHeader('Set-Cookie','clinic='+key+'; HttpOnly; SameSite=Strict; Path=/')
   return send({})
  }
  check(active,'Session expired. Reload to sign in.')
  switch(req.url){
   case '/profile': query('UPDATE doctor SET name=?,specialty=?,email=?').run(field(b.name),field(b.specialty,false),field(b.email).toLowerCase());break
   case '/patient':
    check(/^\d{1,3}$/.test(b.age) && +b.age<=130)
    return send({id:query('INSERT INTO patients(name,age,phone) VALUES(?,?,?)').run(field(b.name),+b.age,field(b.phone,false)).lastInsertRowid})
   case '/medicine':
    check(query('INSERT OR IGNORE INTO medicines(name) VALUES(?)').run(field(b.name)).changes,'Medicine already exists.')
    break
   case '/prescribe':{
    check(query('SELECT id FROM patients WHERE id=?').get(b.patient))
    check(Array.isArray(b.items)&&b.items.length)
    const items=b.items.map(i=>{
     const med=query('SELECT name FROM medicines WHERE id=?').get(i.id)
     check(med)
     return [med.name,field(i.dose),field(i.frequency),field(i.duration),field(i.notes,false)]
    })
    query('INSERT INTO prescriptions(patient,created,items) VALUES(?,?,?)').run(b.patient,new Date().toISOString(),JSON.stringify(items))
    break
   }
   case '/state':return send({doctor:query('SELECT name,email,specialty FROM doctor').get(),patients:query('SELECT * FROM patients ORDER BY id DESC').all(),medicines:query('SELECT * FROM medicines ORDER BY name').all(),rx:query('SELECT * FROM prescriptions ORDER BY id DESC').all()})
   default:check(false)
  }
  send({})
 }catch(e){res.statusCode=400;send({error:e.constructor===Error && !e.code?e.message:'Unable to save. Check the details.'})}
}).listen(port,'127.0.0.1',()=>console.log('Clinic running at http://127.0.0.1:'+port))
