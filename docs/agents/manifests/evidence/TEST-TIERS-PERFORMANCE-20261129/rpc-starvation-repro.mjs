import { fork } from 'node:child_process';
import { setImmediate } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { c as createRuntimeRpc } from '../../../../../node_modules/vitest/dist/chunks/rpc.-pEldfrD.js';
if(process.argv[2]) {
 const {rpc}=createRuntimeRpc({timeout:60,on(fn){process.on('message',fn)},post(message){process.send(message)}});
 await setImmediate();
 const result=rpc.onTaskUpdate([]).then(()=>({ok:true}),error=>({ok:false,error:error.message}));
 const wait=new Int32Array(new SharedArrayBuffer(4));
 for(let n=0;n<2;n++){Atomics.wait(wait,0,0,40);if(process.argv[2]==='yield')await setImmediate();else await Promise.resolve()}
 const actual=await result;
 console.log(JSON.stringify({mode:process.argv[2],result:actual}));
 assert.equal(actual.ok,process.argv[2]==='yield');
 if(!actual.ok)assert.match(actual.error,/Timeout calling "onTaskUpdate"/);
 process.disconnect();
} else {
 for(const mode of ['blocked','yield'])await new Promise((resolve,reject)=>{
 const child=fork(new URL(import.meta.url),[mode]);child.on('message',message=>child.send({t:'s',i:message.i,r:true}));child.on('exit',code=>code===0?resolve():reject(new Error(String(code))));
 });
}
