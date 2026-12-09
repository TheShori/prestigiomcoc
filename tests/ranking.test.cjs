const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const {test}=require('node:test');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
function el(classes=''){return {value:'',dataset:{},children:[],classList:{s:new Set(classes.split(' ')),add(x){this.s.add(x)},remove(x){this.s.delete(x)},contains(x){return this.s.has(x)}},set innerHTML(x){this.html=x;this.children=[]},get innerHTML(){return this.html},appendChild(x){this.children.push(x)}}}
test('ranking, filters and open details react to live changes without writing champion records',async()=>{
 const elements=new Map();for(const m of html.matchAll(/<[^>]+id="([^"]+)"[^>]*>/g))elements.set(m[1],el(m[0].match(/class="([^"]*)"/)?.[1]));
 elements.get('prestigeSortSelect').value='r5_base';
 let snapshot,writes=0,offline=false;
 const payload={data:Array.from({length:200},(_,i)=>({id:i+1,name:i===0?'Doctor Doom':i===1?'Hulk':`Champion ${i}`,rarity:[7],ascend:true,pi:i===0?47000:48000,pi_75:i===0?40000:41000,pi_74:33000}))};
 const document={getElementById:id=>elements.get(id),createElement:()=>el(),addEventListener(){},removeEventListener(){},visibilityState:'visible'};
 const firestore=()=>({collection:collection=>({doc:()=>({onSnapshot:fn=>{snapshot=fn},set:()=>{if(collection==='tierlist')writes++;return Promise.resolve()}})})});
 firestore.FieldValue={increment:()=>1,serverTimestamp:()=>0};
 const ctx=vm.createContext({console,document,firebase:{initializeApp(){},auth:()=>({onAuthStateChanged(){}}),firestore},sessionStorage:{getItem(){},setItem(){}},localStorage:{getItem(){},setItem(){}},fetch:async()=>{if(offline)throw Error('offline');return {ok:true,json:async()=>payload}},AbortController,setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){}});ctx.window=ctx;
 vm.runInContext(fs.readFileSync(__dirname+'/../prestige-sync.js','utf8'),ctx);
 for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],ctx);
 const chars=[{id:'doom',name:'Doctor Muerte',clase:'Mistico',prestige:{r5_base:1}},{id:'hulk',name:'Hulk',clase:'Cientifico',prestige:{r5_base:2}}];
 snapshot({exists:true,data:()=>({characters:chars})});await vm.runInContext('prestigeSync.refresh()',ctx);
 const rows=()=>elements.get('prestigeTableBody').children;
 assert.match(rows()[0].innerHTML,/Hulk/);assert.match(rows()[1].innerHTML,/40\.000/);
 ctx.openDetailModal('doom');payload.data[0].pi_75=50000;payload.data[0].pi=58000;await vm.runInContext('prestigeSync.refresh()',ctx);
 assert.match(rows()[0].innerHTML,/Doctor Muerte/);assert.match(elements.get('detailPrestigeValues').innerHTML,/50\.000/);
 for(const mode of ['cascade_r5a2',...require('../prestige-sync.js').keys]){elements.get('prestigeSortSelect').value=mode;ctx.renderPrestigeView();assert.equal(rows().length,2)}
 vm.runInContext("activePrestigeClass='Cientifico'",ctx);ctx.renderPrestigeView();assert.equal(rows().length,1);assert.match(rows()[0].innerHTML,/Hulk/);
 vm.runInContext("activePrestigeClass='ALL'",ctx);elements.get('prestigeSearchInput').value='muerte';ctx.renderPrestigeView();assert.equal(rows().length,1);
 offline=true;await ctx.autoFillOfficialPrestige();assert.match(elements.get('prestigeSource').innerText,/Última copia válida/);assert.match(elements.get('detailPrestigeValues').innerHTML,/50\.000/);
 assert.equal(writes,0);assert.equal(chars[0].prestige.r5_base,1);
 vm.runInContext('prestigeSync.stop()',ctx);
});
