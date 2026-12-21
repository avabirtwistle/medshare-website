export const strategies = [
 ['A','Non-hedged','none','One active request per chunk.','Baseline. Identical adaptive primary scheduling across all six strategies.'],
 ['B','Immediate','immediate','Duplicate eligible requests immediately.','Aggressive duplication tests the cost of speculative requests.'],
 ['C','Fixed-delay','fixed','Launch after 40 ms if still pending.','A static timer tests whether a fixed threshold avoids unnecessary duplication.'],
 ['D','Adaptive','adaptive','Launch after max(25 ms, mean + 2σ).','A peer-specific latency threshold and alternate ECT gate adapt to observed performance.'],
 ['E','Endgame','endgame','Duplicate eligible chunks once the endgame begins.','Isolates the value of waiting until the remaining work is already requested.'],
 ['F','Critical-path','critical-path','Hedge only if predicted makespan improves by at least 15 ms.','Ranks endgame candidates by predicted benefit, with capacity suppression.']
];
export const conditions={homogeneous:'Homogeneous',heterogeneous:'Heterogeneous',independent_straggler:'Independent straggler',mid_transfer_slowdown:'Mid-transfer slowdown',shared_recv:'Shared receive',correlated_straggler:'Multi-peer straggler',positive_control_sticky:'Sticky positive control'};
export function parseEvents(events, metrics){
 const requests=[]; const active=new Map(); let critical=0;
 for(const event of events){
  const key=`${event.chunk}:${event.peer}`;
  if(event.event==='assign_primary'||event.event==='assign_hedge'){
   const req={id:`${event.chunk}-${event.peer}-${requests.length}`,chunk:event.chunk,peer:event.peer,role:event.event==='assign_primary'?'primary':'hedge',start:event.t_ms,end:event.t_ms,status:'pending'};
   requests.push(req);active.set(key,req);
  }else if(event.event==='verified'||event.event==='abort_loser'){
   const request=active.get(key);if(request){request.end=event.t_ms;request.status=event.event==='verified'?'winner':'cancelled';active.delete(key)}
   if(event.event==='verified')critical=event.chunk;
  }
 }
 for(const r of active.values()) r.end=metrics.completion_ms;
 return {requests,events,metrics,critical,count:metrics.chunk_count,completion:metrics.completion_ms, duration:Math.max(metrics.completion_ms,...requests.map(r=>r.end))};
}
// Browser model of the research policy, with deterministic service observations and a shared workload.
export function simulate(strategy,options){
 const {chunks,peers,pipeline,scenario,seed,delay,margin,budget,min,k,slowdown}=options;
 let state=seed>>>0;const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const speeds=Array.from({length:peers},(_,p)=>scenario==='homogeneous'?1:scenario==='heterogeneous'?(0.65+p*.5):1);
 const jobs=Array.from({length:chunks},()=>Array.from({length:peers},(_,p)=>{const transient=(scenario.includes('straggler')||scenario==='positive_control_sticky')&&rand()<(scenario==='positive_control_sticky'&&p===0?.75:.14)?1+slowdown/50:1;return (12+rand()*8)/speeds[p]*transient}));
 let now=0,unrequested=0,dups=0,complete=0;const events=[],active=[],done=new Set();const observed=Array.from({length:peers},()=>[18]);let endgame=false;
 const emit=(event,req,extra={})=>events.push({t_ms:now,event,peer:req?.peer??-1,chunk:req?.chunk??-1,done:done.size,unrequested:chunks-unrequested,...extra});
 const occupancy=p=>active.filter(r=>r.peer===p).length;
 const estimate=p=>observed[p].reduce((a,b)=>a+b,0)/observed[p].length;
 const predicted=r=>Math.max(0,estimate(r.peer)-(now-r.start));
 function issue(chunk,peer,role){let duration=jobs[chunk][peer];if(scenario==='mid_transfer_slowdown'&&now>chunks*2&&peer===0)duration*=1+slowdown/100;if(scenario==='shared_recv')duration*=1+active.length*.30;const req={chunk,peer,role,start:now,end:now+duration};active.push(req);emit(role==='primary'?'assign_primary':'assign_hedge',req);if(role==='hedge')dups++}
 function schedule(){
  while(unrequested<chunks){const available=Array.from({length:peers},(_,p)=>p).filter(p=>occupancy(p)<pipeline).sort((a,b)=>(estimate(a)*(1+occupancy(a)))-(estimate(b)*(1+occupancy(b))));if(!available.length)break;issue(unrequested++,available[0],'primary')}
  if(unrequested===chunks&&!endgame){endgame=true;emit('endgame_start',null)}
  if(strategy==='A'||(strategy==='E'||strategy==='F')&&!endgame)return;
  for(let p=0;p<peers;p++)while(occupancy(p)<pipeline&&dups<Math.floor(chunks*budget/100)){
   const primary=active.filter(r=>r.role==='primary'&&r.peer!==p&&!active.some(h=>h.chunk===r.chunk&&h.role==='hedge'));
   const before=Math.max(0,...active.filter(r=>r.role==='primary').map(predicted));
   const eligible=primary.map(r=>{const age=now-r.start;const mean=estimate(r.peer),variance=observed[r.peer].reduce((s,x)=>s+(x-mean)**2,0)/observed[r.peer].length;const threshold=strategy==='C'?delay:strategy==='D'?Math.max(min,mean+k*Math.sqrt(variance)):0;const alt=estimate(p)*(1+occupancy(p));const after=Math.max(...active.filter(x=>x.role==='primary').map(x=>x===r?Math.min(predicted(x),alt):predicted(x)),0);return {r,age,threshold,alt,benefit:before-after}}).filter(x=>x.age>=x.threshold&&(strategy!=='D'||x.alt<predicted(x.r))&&(strategy!=='F'||x.benefit>=margin&&!(speeds[p]>1.5*speeds[x.r.peer]&&x.age<estimate(x.r.peer))));
   if(strategy==='F')eligible.sort((a,b)=>b.benefit-a.benefit);if(!eligible.length)break;const selected=eligible[0];issue(selected.r.chunk,p,'hedge');if(strategy==='F')emit('hedge_decision',{chunk:selected.r.chunk,peer:p},{predicted_benefit_ms:selected.benefit});
  }
 }
 schedule();while(done.size<chunks&&active.length){let next=Math.min(...active.map(r=>r.end));if(strategy==='C'||strategy==='D'){for(const r of active.filter(x=>x.role==='primary')){const mean=estimate(r.peer),sigma=Math.sqrt(observed[r.peer].reduce((s,x)=>s+(x-mean)**2,0)/observed[r.peer].length);let trigger=r.start+(strategy==='C'?delay:Math.max(min,mean+k*sigma));if(trigger>now+1e-7)next=Math.min(next,trigger)}}now=next;const finishing=active.filter(r=>r.end<=now+1e-7);for(const r of finishing){if(done.has(r.chunk))continue;done.add(r.chunk);complete=now;observed[r.peer].push(now-r.start);emit('verified',r);for(const loser of active.filter(x=>x.chunk===r.chunk&&x!==r))emit('abort_loser',loser);for(let i=active.length-1;i>=0;i--)if(active[i].chunk===r.chunk)active.splice(i,1)}schedule()}
 return parseEvents(events,{completion_ms:complete,chunk_count:chunks,duplicate_requests_issued:dups,issued_payload_amp:1+dups/chunks,success:done.size===chunks});
}
