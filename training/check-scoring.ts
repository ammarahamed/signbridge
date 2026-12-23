// Usage: npx tsx training/check-scoring.ts <fixture.json>  ({ X: recorded hands, y: letters }, written by final.py)
import fs from 'fs';import {Coach,traceJ,traceZ} from '../src/lib/scoring/coach';
import poses from './recorded-poses.json';
import {realSigns} from '../src/lib/signs/sign-data';
const f=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const raw=(q:any)=>q.map(([x,y,z]:any)=>[x/10*3/4+.5,-y/10+.6,-z/10*3/4]);
const run=(t:string,lm:any,ms=1200)=>{const c=new Coach(t);let r:any;for(let i=0;i<=ms;i+=33)r=c.update(lm,4/3,1000+i);return r};
// 1. recorded poses must pass as themselves and nothing else
const L='ABCDEFGHIKLMNOPQRSTUVWXY'.split(''),N='0123456789'.split('');
const P:any=poses;P['0']=P.O;P['2']=P.V;P['6']=P.W;P['9']=P.F;
for(const S of [L,N]){let own=0,bad:string[]=[],w=0;for(const a of S)for(const b of S){const r=run(a,raw(P[b]));if(a===b){r.passed?own++:bad.push(a+':'+r.headline+' '+r.tip)}else if(r.passed)bad.push(`show ${b} passes ${a}`)}console.log(S.length,'own pass',own,bad)}
// 2. real recordings, held steady, vs every letter (sampled)
let own=0,n=0,wrong=0,wn=0;const wp:any={};
for(let i=0;i<f.X.length;i+=3){const y=f.y[i];if(y==='1')continue;n++;if(run(y,f.X[i],800).passed)own++;for(const t of L)if(t!==y){wn++;if(run(t,f.X[i],800).passed){wrong++;wp[y+'>'+t]=(wp[y+'>'+t]||0)+1}}}
console.log('real recordings (includes training data): own',(own/n).toFixed(3),'wrong pairs',(wrong/wn*100).toFixed(3)+'%',wp);
// numbers on real lookalike letters
for(const [l,d] of [['V','2'],['W','6'],['F','9'],['O','0'],['1','1']]){const s=f.X.filter((_:any,i:number)=>f.y[i]===l);console.log(l,'as',d,(s.filter((x:any)=>run(d,x,800).passed).length/s.length).toFixed(2),'as other',N.filter(k=>k!==d).map(k=>s.filter((x:any)=>run(k,x,800).passed).length).join(','))}
// 3. motion
const mv=(t:string,lm:any,path:(u:number)=>[number,number])=>{const c=new Coach(t);let r:any;for(let i=0;i<500;i+=33)r=c.update(lm,4/3,1000+i);for(let i=0;i<=1200;i+=33){const [dx,dy]=path(i/1200);r=c.update(lm.map(([x,y,z]:any)=>[x+dx,y+dy,z]),4/3,1500+i)}return r.passed};
const I=raw(P.I),One=raw(P['1']);
const J=(u:number):[number,number]=>u<.6?[0,u/.6*.25]:[(u-.6)/.4*.15,.25-(u-.6)/.4*.05];
const Z=(u:number):[number,number]=>u<.33?[-u*3*.2,0]:u<.66?[-.2+(u-.33)*3*.2,(u-.33)*3*.2]:[-(u-.66)*3*.2,.2];
const still=():[number,number]=>[0,0],wave=(u:number):[number,number]=>[Math.sin(u*14)*.1,0],dn=(u:number):[number,number]=>[0,u*.25];
console.log('J: J',mv('J',I,J),'still',mv('J',I,still),'down only',mv('J',I,dn),'pointing shape',mv('J',One,J));
console.log('Z: Z',mv('Z',One,Z),'still',mv('Z',One,still),'wave no drop',mv('Z',One,wave),'pinky shape',mv('Z',I,Z));
console.log(run('M',raw(P.N)),run('U',raw(P.V)).tip,'|',run('3',raw(P['5'])).tip);
