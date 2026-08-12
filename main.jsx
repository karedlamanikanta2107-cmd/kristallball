import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import axios from "axios";
import "./style.css";

const API="http://localhost:4000/api";
const api=axios.create({baseURL:API});
function App(){
 const [token,setToken]=useState(localStorage.getItem("token"));
 const [user,setUser]=useState(JSON.parse(localStorage.getItem("user")||"null"));
 const [login,setLogin]=useState({username:"admin_user",password:"AdminPass123!"});
 const [data,setData]=useState(null),[bases,setBases]=useState([]),[types,setTypes]=useState([]);
 const [purchase,setPurchase]=useState({baseId:1,equipmentTypeId:1,quantity:1});
 const [transfer,setTransfer]=useState({fromBaseId:1,toBaseId:2,equipmentTypeId:1,quantity:1});
 const authHeaders=()=>({headers:{Authorization:`Bearer ${token}`}});
 async function load(){
  const [d,b,t]=await Promise.all([
   api.get("/dashboard",authHeaders()),api.get("/bases",authHeaders()),api.get("/equipment-types",authHeaders())
  ]);
  setData(d.data);setBases(b.data);setTypes(t.data);
 }
 useEffect(()=>{if(token)load().catch(console.error)},[token]);
 async function doLogin(e){
  e.preventDefault();
  try{const r=await api.post("/auth/login",login);localStorage.setItem("token",r.data.token);localStorage.setItem("user",JSON.stringify(r.data.user));setToken(r.data.token);setUser(r.data.user)}
  catch(e){alert(e.response?.data?.error||"Login failed")}
 }
 function logout(){localStorage.clear();setToken(null);setUser(null)}
 async function post(path,body){try{await api.post(path,body,authHeaders());alert("Saved successfully");load()}catch(e){alert(e.response?.data?.error||"Request failed")}}
 if(!token) return <div className="login"><form onSubmit={doLogin}><h1>Kristallball</h1><p>Military Asset Management Demo</p><input value={login.username} onChange={e=>setLogin({...login,username:e.target.value})}/><input type="password" value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/><button>Login</button><small>Try admin_user / AdminPass123!</small></form></div>;
 return <main><header><div><h1>Kristallball Asset Management</h1><span>{user.username} · {user.role}</span></div><button onClick={logout}>Logout</button></header>
 <section className="cards">{data&&Object.entries({Opening:data.opening,"Purchases":data.purchases,"Transfers In":data.transfersIn,"Transfers Out":data.transfersOut,"Net Movement":data.netMovement,Assigned:data.assigned,Expended:data.expended,Closing:data.closing}).map(([k,v])=><div className="card" key={k}><span>{k}</span><strong>{v}</strong></div>)}</section>
 <section className="grid">
 <div className="panel"><h2>Record Purchase</h2><select value={purchase.baseId} onChange={e=>setPurchase({...purchase,baseId:+e.target.value})}>{bases.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><select value={purchase.equipmentTypeId} onChange={e=>setPurchase({...purchase,equipmentTypeId:+e.target.value})}>{types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><input type="number" min="1" value={purchase.quantity} onChange={e=>setPurchase({...purchase,quantity:+e.target.value})}/><button onClick={()=>post("/purchases",purchase)}>Add Purchase</button></div>
 <div className="panel"><h2>Transfer Assets</h2><select value={transfer.fromBaseId} onChange={e=>setTransfer({...transfer,fromBaseId:+e.target.value})}>{bases.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><select value={transfer.toBaseId} onChange={e=>setTransfer({...transfer,toBaseId:+e.target.value})}>{bases.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><select value={transfer.equipmentTypeId} onChange={e=>setTransfer({...transfer,equipmentTypeId:+e.target.value})}>{types.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><input type="number" min="1" value={transfer.quantity} onChange={e=>setTransfer({...transfer,quantity:+e.target.value})}/><button onClick={()=>post("/transfers",transfer)}>Transfer</button></div>
 </section>
 <div className="formula"><b>Closing Balance = Opening + Net Movement − Assigned − Expended</b><br/>Net Movement = Purchases + Transfers In − Transfers Out</div>
 </main>
}
createRoot(document.getElementById("root")).render(<App/>);
