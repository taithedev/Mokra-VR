import test from 'node:test';
import assert from 'node:assert/strict';
import { optionalPlayFab, playerBans, playerInventory } from '../lib/playfab.mjs';
test('provider failures and malformed data do not break available account panels',async()=>{
 process.env.MOKRA_PLAYFAB_TITLE_ID='TEST';process.env.MOKRA_PLAYFAB_SECRET_KEY='synthetic';
 const mock=data=>async()=>({ok:true,json:async()=>({data})});
 const [bans,inventory,stats]=await Promise.all([
  optionalPlayFab('GetUserBans',{},playerBans,mock({BanData:[null]})),
  optionalPlayFab('GetUserInventory',{},playerInventory,mock({Inventory:[{ItemId:'hat'}],VirtualCurrency:{CR:42}})),
  optionalPlayFab('GetPlayerStatistics',{},d=>d.Statistics.map(e=>e.Value),mock({Statistics:null}))
 ]);
 assert.equal(bans,null);assert.deepEqual(inventory,{items:[{id:'hat',name:'hat',count:1}],balances:[{code:'CR',amount:42}]});assert.equal(stats,null);
 assert.equal(await optionalPlayFab('GetUserBans',{},playerBans,async()=>{throw Error('offline')}),null);
 assert.deepEqual(await optionalPlayFab('GetUserBans',{},playerBans,mock({BanData:[]})),[]);
 assert.equal(await optionalPlayFab('GetUserBans',{},playerBans,mock({})),null);
 assert.equal(await optionalPlayFab('GetUserInventory',{},playerInventory,mock({Inventory:'invalid'})),null);
});
