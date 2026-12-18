import test from 'node:test';
import assert from 'node:assert/strict';
import {callDeveloper} from '../lib/developer-client.mjs';
const reply=(status,body)=>async()=>new Response(body,{status});
test('passes the original action and request configuration', async()=>{
 const data = await callDeveloper({action:'download',id:'fixture'}, {request:async(url,options)=>{
 assert.equal(url,'/api/developer');assert.equal(options.method,'POST');assert.equal(options.cache,'no-store');
 assert.deepEqual(JSON.parse(options.body),{action:'download',id:'fixture'});
 return new Response('{"url":"https://example.invalid/fixture"}');
 }});
 assert.match(data.url,/fixture/);
});
test('preserves useful errors and handles HTML login or rate-limit responses', async()=>{
 await assert.rejects(callDeveloper(null,{request:reply(403,'{"error":"Developer access required"}')}),/Developer access required/);
 await assert.rejects(callDeveloper(null,{request:reply(401,'<html>')}),/Sign in/);
 await assert.rejects(callDeveloper(null,{request:reply(429,'<html>')}),/Too many requests/);
});
test('rejects non-JSON success and gives a safe mutation recovery hint', async()=>{
 await assert.rejects(callDeveloper(null,{request:reply(200,'<html>')}),/unexpected developer workspace/);
 await assert.rejects(callDeveloper({action:'publish'},{request:reply(502,'{"error":"internal secret"}')}),/Refresh to check whether it completed/);
});
test('distinguishes timeout from network failure', async()=>{
 await assert.rejects(callDeveloper(null,{request:async()=>{throw new TypeError('offline');}}),/Check your connection/);
 await assert.rejects(callDeveloper({action:'publish'},{request:async()=>{throw new DOMException('test','TimeoutError');}}),/timed out.*Refresh/);
});

test('rejects partial workspace JSON before the portal attempts to render it', async()=>{
 const valid={user:{role:'owner'},builds:[],team:[],storageReady:false};
 for(const shape of [{},{...valid,user:null},{...valid,user:{}},{...valid,builds:[null]},{...valid,team:null}]){
  await assert.rejects(callDeveloper(null,{request:reply(200,JSON.stringify(shape))}),/unexpected developer workspace/);
 }
 assert.deepEqual(await callDeveloper(null,{request:reply(200,JSON.stringify(valid))}),valid);
});
