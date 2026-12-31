const express=require('express');
const http=require('http');
const {Server}=require('socket.io');
const path=require('path');
const app=express(),server=http.createServer(app);
const io=new Server(server,{cors:{origin:"*"}});
app.use(express.static(path.join(__dirname,'public')));
app.get('/health',(req,res)=>res.json({ok:true,game:'Strike Arena Online'}));
const rooms=new Map();const MAX=10;
const randColor=()=>[0x3d91c9,0xc64d42,0x42a66b,0xb28b38,0x8461b8][Math.floor(Math.random()*5)];
function publicRoom(){for(const [code,r] of rooms)if(!r.private&&r.players.size<MAX)return code;let code='PUB'+Math.random().toString(36).slice(2,5).toUpperCase();rooms.set(code,{private:false,players:new Map(),host:null,started:false});return code}
function snapshot(r){return [...r.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,x:p.x,z:p.z,yaw:p.yaw,hp:p.hp}))}
function sendRoom(code){const r=rooms.get(code);if(!r)return;io.to(code).emit('room:update',{players:snapshot(r)});if(!r.players.size)rooms.delete(code)}
function enter(s,code,name){const r=rooms.get(code);if(!r)return s.emit('room:error','اتاق پیدا نشد');if(r.players.size>=MAX)return s.emit('room:error','ظرفیت اتاق تکمیل است');if(r.started)return s.emit('room:error','مسابقه شروع شده است');if(s.data.room)leave(s);s.join(code);s.data.room=code;const p={id:s.id,name:String(name||'Player').slice(0,16),color:randColor(),x:(Math.random()-.5)*20,z:15+Math.random()*5,yaw:0,hp:100};r.players.set(s.id,p);if(!r.host)r.host=s.id;s.emit('room:joined',{code,private:r.private,host:r.host,players:snapshot(r)});sendRoom(code)}
function leave(s){const code=s.data.room;if(!code)return;const r=rooms.get(code);s.leave(code);s.data.room=null;if(r){r.players.delete(s.id);if(r.host===s.id)r.host=r.players.keys().next().value||null;sendRoom(code)}}
io.on('connection',s=>{
 s.on('room:public',d=>{let c=publicRoom();enter(s,c,d?.name)});
 s.on('room:create',d=>{let c;do{c=Math.random().toString(36).slice(2,8).toUpperCase()}while(rooms.has(c));rooms.set(c,{private:true,players:new Map(),host:null,started:false});enter(s,c,d?.name)});
 s.on('room:join',d=>enter(s,String(d?.code||'').toUpperCase(),d?.name));
 s.on('room:leave',()=>leave(s));
 s.on('game:start',()=>{let code=s.data.room,r=rooms.get(code);if(!r||r.host!==s.id)return;if(r.players.size<1)return;r.started=true;io.to(code).emit('game:start',{room:code})});
 s.on('player:move',d=>{let code=s.data.room,r=rooms.get(code),p=r?.players.get(s.id);if(!p||!r.started)return;let x=Number(d.x),z=Number(d.z),yaw=Number(d.yaw);if(![x,z,yaw].every(Number.isFinite))return;p.x=Math.max(-27,Math.min(27,x));p.z=Math.max(-25,Math.min(25,z));p.yaw=yaw;s.to(code).emit('player:state',{id:s.id,name:p.name,x:p.x,z:p.z,yaw:p.yaw,color:p.color})});
 s.on('player:shoot',d=>{let code=s.data.room,r=rooms.get(code),p=r?.players.get(s.id);if(!p||!r.started)return;const yaw=Number(d.yaw),pitch=Number(d.pitch);if(!Number.isFinite(yaw)||!Number.isFinite(pitch))return;s.to(code).emit('player:shot',{id:s.id})});
 s.on('disconnect',()=>leave(s));
});
const port=process.env.PORT||3000;server.listen(port,()=>console.log('Strike Arena server listening on '+port));
