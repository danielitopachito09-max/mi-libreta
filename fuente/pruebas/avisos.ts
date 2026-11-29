import assert from "node:assert/strict";
import {enable,enabled,testPush} from "../lib/notifications";
import {fresh} from "../lib/ledger";
async function run(){
 const values=new Map<string,string>(),calls:string[]=[];
 const browser=new EventTarget();
 Object.assign(browser,{PushManager:class {},Notification:{permission:"default"}});
 Object.assign(globalThis,{window:browser,Notification:(browser as any).Notification,
   localStorage:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)}});
 const subscription={toJSON:()=>({endpoint:"device-for-test"})};
 const registration={pushManager:{getSubscription:async()=>subscription,subscribe:async(options:{applicationServerKey:string})=>{
   calls.push("subscribe");assert.match(options.applicationServerKey,/^[\w-]{87}$/);return subscription;
 }}};
 Object.defineProperty(globalThis,"navigator",{configurable:true,value:{onLine:true,serviceWorker:{ready:Promise.resolve(registration)}}});
 let online=false;
 globalThis.fetch=async(url,req)=>{
   calls.push(new URL(String(url)).pathname);if(!online)throw TypeError("Load failed");
   const body=JSON.parse(req!.body as string);
   assert.equal(req!.mode,"cors");assert.equal(req!.credentials,"omit");assert.equal(new Headers(req!.headers).get("Content-Type"),"text/plain;charset=UTF-8");
   assert.match(body.deviceToken,/^[\w-]{43}$/);assert(!("notes" in body));return Response.json({ok:true});
 };
 const first=enable(registration as any,fresh(),0);
 assert.deepEqual(calls,["subscribe"]);
 await assert.rejects(first,/servicio de avisos/);assert.equal(enabled(),false);
 online=true;await enable(registration as any,fresh(),0);assert.equal(enabled(),true);
 await testPush();assert.deepEqual(calls,["subscribe","/sync","subscribe","/sync","/test"]);
 (browser as any).Notification.permission="denied";await assert.rejects(enable(registration as any,fresh(),0),/Ajustes/);
 console.log("Gesto directo, error de conexión, reintento y confirmación de avisos verificados.");
}
run().catch(error=>{console.error(error);process.exitCode=1;});
