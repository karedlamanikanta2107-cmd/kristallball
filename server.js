import express from "express";
import cors from "cors";
import helmet from "helmet";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "development-only-change-this-secret";
const db = new Database("kristallball.db");

app.use(helmet());
app.use(cors());
app.use(express.json());

db.exec(`
CREATE TABLE IF NOT EXISTS bases(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL,
 base_id INTEGER,
 FOREIGN KEY(base_id) REFERENCES bases(id)
);
CREATE TABLE IF NOT EXISTS equipment_types(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS movements(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 type TEXT NOT NULL,
 equipment_type_id INTEGER NOT NULL,
 base_id INTEGER NOT NULL,
 quantity INTEGER NOT NULL,
 related_base_id INTEGER,
 description TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS assignments(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 equipment_type_id INTEGER NOT NULL,
 base_id INTEGER NOT NULL,
 quantity INTEGER NOT NULL,
 personnel TEXT NOT NULL,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS expenditures(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 equipment_type_id INTEGER NOT NULL,
 base_id INTEGER NOT NULL,
 quantity INTEGER NOT NULL,
 reason TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS audit_logs(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER,
 action TEXT NOT NULL,
 details TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

function seed() {
  const baseCount = db.prepare("SELECT COUNT(*) c FROM bases").get().c;
  if (!baseCount) {
    db.prepare("INSERT INTO bases(name) VALUES (?)").run("Fort Alpha");
    db.prepare("INSERT INTO bases(name) VALUES (?)").run("Fort Bravo");
  }
  const eqCount = db.prepare("SELECT COUNT(*) c FROM equipment_types").get().c;
  if (!eqCount) {
    ["Vehicles","Weapons","Ammunition"].forEach(n =>
      db.prepare("INSERT INTO equipment_types(name) VALUES (?)").run(n)
    );
  }
  const userCount = db.prepare("SELECT COUNT(*) c FROM users").get().c;
  if (!userCount) {
    const alpha = db.prepare("SELECT id FROM bases WHERE name='Fort Alpha'").get().id;
    const insert = db.prepare("INSERT INTO users(username,password_hash,role,base_id) VALUES (?,?,?,?)");
    insert.run("admin_user", bcrypt.hashSync("AdminPass123!", 10), "ADMIN", null);
    insert.run("commander_alpha", bcrypt.hashSync("CommandPass123!", 10), "COMMANDER", alpha);
    insert.run("logistics_officer", bcrypt.hashSync("LogisticsPass123!", 10), "LOGISTICS", alpha);
  }
}
seed();

function auth(req,res,next){
  const token=(req.headers.authorization||"").replace("Bearer ","");
  try { req.user=jwt.verify(token,JWT_SECRET); next(); }
  catch { res.status(401).json({error:"Unauthorized"}); }
}
function roles(...allowed){
  return (req,res,next)=> allowed.includes(req.user.role) ? next() : res.status(403).json({error:"Forbidden"});
}
function allowedBase(req, baseId){
  return req.user.role==="ADMIN" || Number(baseId)===Number(req.user.baseId);
}
function audit(userId, action, details){
  db.prepare("INSERT INTO audit_logs(user_id,action,details) VALUES (?,?,?)")
    .run(userId,action,JSON.stringify(details));
}

app.get("/api/health",(req,res)=>res.json({status:"ok"}));

app.post("/api/auth/login",(req,res)=>{
  const {username,password}=req.body;
  const u=db.prepare("SELECT * FROM users WHERE username=?").get(username);
  if(!u || !bcrypt.compareSync(password,u.password_hash))
    return res.status(401).json({error:"Invalid username or password"});
  const token=jwt.sign({userId:u.id,username:u.username,role:u.role,baseId:u.base_id},JWT_SECRET,{expiresIn:"8h"});
  res.json({token,user:{username:u.username,role:u.role,baseId:u.base_id}});
});

app.get("/api/bases",auth,(req,res)=>res.json(db.prepare("SELECT * FROM bases").all()));
app.get("/api/equipment-types",auth,(req,res)=>res.json(db.prepare("SELECT * FROM equipment_types").all()));

app.get("/api/dashboard",auth,(req,res)=>{
  const baseId=req.query.baseId;
  if(baseId && !allowedBase(req,baseId)) return res.status(403).json({error:"Base access denied"});
  const params=[];
  let where="";
  if(req.user.role!=="ADMIN"){ where=" AND base_id=?"; params.push(req.user.baseId); }
  else if(baseId){ where=" AND base_id=?"; params.push(baseId); }

  const opening = db.prepare(`SELECT COALESCE(SUM(quantity),0) q FROM movements WHERE type='PURCHASE' ${where}`).get(...params).q;
  const purchases = db.prepare(`SELECT COALESCE(SUM(quantity),0) q FROM movements WHERE type='PURCHASE' ${where}`).get(...params).q;
  const tin = db.prepare(`SELECT COALESCE(SUM(quantity),0) q FROM movements WHERE type='TRANSFER_IN' ${where}`).get(...params).q;
  const tout = db.prepare(`SELECT COALESCE(SUM(quantity),0) q FROM movements WHERE type='TRANSFER_OUT' ${where}`).get(...params).q;
  const assigned = db.prepare(`SELECT COALESCE(SUM(quantity),0) q FROM assignments WHERE 1=1 ${where.replace("base_id","base_id")}`).get(...params).q;
  const expended = db.prepare(`SELECT COALESCE(SUM(quantity),0) q FROM expenditures WHERE 1=1 ${where}`).get(...params).q;
  const netMovement=purchases+tin-tout;
  const closing=opening+netMovement-assigned-expended;
  res.json({opening,purchases,transfersIn:tin,transfersOut:tout,netMovement,assigned,expended,closing});
});

app.post("/api/purchases",auth,roles("ADMIN","LOGISTICS"),(req,res)=>{
  const {baseId,equipmentTypeId,quantity,description=""}=req.body;
  if(!allowedBase(req,baseId)) return res.status(403).json({error:"Base access denied"});
  if(!Number.isInteger(quantity)||quantity<=0) return res.status(400).json({error:"Quantity must be positive"});
  const info=db.prepare("INSERT INTO movements(type,equipment_type_id,base_id,quantity,description) VALUES ('PURCHASE',?,?,?,?)")
    .run(equipmentTypeId,baseId,quantity,description);
  audit(req.user.userId,"PURCHASE",{movementId:info.lastInsertRowid,baseId,equipmentTypeId,quantity});
  res.status(201).json({message:"Purchase recorded"});
});

app.post("/api/transfers",auth,roles("ADMIN","LOGISTICS"),(req,res)=>{
  const {fromBaseId,toBaseId,equipmentTypeId,quantity,description=""}=req.body;
  if(!allowedBase(req,fromBaseId)) return res.status(403).json({error:"Source base access denied"});
  if(fromBaseId===toBaseId) return res.status(400).json({error:"Bases must be different"});
  if(!Number.isInteger(quantity)||quantity<=0) return res.status(400).json({error:"Quantity must be positive"});

  const tx=db.transaction(()=>{
    const balance = db.prepare(`
      SELECT
      COALESCE((SELECT SUM(quantity) FROM movements WHERE base_id=? AND equipment_type_id=? AND type IN ('PURCHASE','TRANSFER_IN')),0)
      - COALESCE((SELECT SUM(quantity) FROM movements WHERE base_id=? AND equipment_type_id=? AND type='TRANSFER_OUT'),0)
      - COALESCE((SELECT SUM(quantity) FROM assignments WHERE base_id=? AND equipment_type_id=?),0)
      - COALESCE((SELECT SUM(quantity) FROM expenditures WHERE base_id=? AND equipment_type_id=?),0) AS balance
    `).get(fromBaseId,equipmentTypeId,fromBaseId,equipmentTypeId,fromBaseId,equipmentTypeId,fromBaseId,equipmentTypeId).balance;
    if(balance<quantity) throw new Error(`Insufficient stock. Available: ${balance}`);
    db.prepare("INSERT INTO movements(type,equipment_type_id,base_id,quantity,related_base_id,description) VALUES ('TRANSFER_OUT',?,?,?,?,?)")
      .run(equipmentTypeId,fromBaseId,quantity,toBaseId,description);
    db.prepare("INSERT INTO movements(type,equipment_type_id,base_id,quantity,related_base_id,description) VALUES ('TRANSFER_IN',?,?,?,?,?)")
      .run(equipmentTypeId,toBaseId,quantity,fromBaseId,description);
  });
  try {
    tx();
    audit(req.user.userId,"TRANSFER",{fromBaseId,toBaseId,equipmentTypeId,quantity});
    res.status(201).json({message:"Transfer completed atomically"});
  } catch(e) { res.status(400).json({error:e.message}); }
});

app.post("/api/assignments",auth,(req,res)=>{
  const {baseId,equipmentTypeId,quantity,personnel}=req.body;
  if(!allowedBase(req,baseId)) return res.status(403).json({error:"Base access denied"});
  db.prepare("INSERT INTO assignments(equipment_type_id,base_id,quantity,personnel) VALUES (?,?,?,?)")
    .run(equipmentTypeId,baseId,quantity,personnel);
  audit(req.user.userId,"ASSIGNMENT",{baseId,equipmentTypeId,quantity,personnel});
  res.status(201).json({message:"Assignment recorded"});
});

app.post("/api/expenditures",auth,(req,res)=>{
  const {baseId,equipmentTypeId,quantity,reason=""}=req.body;
  if(!allowedBase(req,baseId)) return res.status(403).json({error:"Base access denied"});
  db.prepare("INSERT INTO expenditures(equipment_type_id,base_id,quantity,reason) VALUES (?,?,?,?)")
    .run(equipmentTypeId,baseId,quantity,reason);
  audit(req.user.userId,"EXPENDITURE",{baseId,equipmentTypeId,quantity,reason});
  res.status(201).json({message:"Expenditure recorded"});
});

app.get("/api/audit-logs",auth,roles("ADMIN"),(req,res)=>{
  res.json(db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100").all());
});

app.listen(PORT,()=>console.log(`API running on http://localhost:${PORT}`));
