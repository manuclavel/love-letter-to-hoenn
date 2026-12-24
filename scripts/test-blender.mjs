import assert from 'node:assert/strict'
import {Round,proximity,npc,lineup} from '../src/blender.js'

// Emerald uses the upper byte plus 24, without wrapping for the player's input.
for(const [seat,start] of [32,224,96,160].entries()){
 for(let a=0;a<256;a++){
  const delta=a+24-start
  assert.equal(proximity(a<<8,seat),delta<0||delta>=48?3:delta>=20&&delta<28?1:2)
 }
}
assert.deepEqual(lineup(0,2).map(p=>p.berry),[0,4,3,2])
assert.deepEqual(lineup(42,1).map(p=>p.berry),[42,0,2])
assert.equal(lineup(30,3)[1].berry,25)
assert.equal(lineup(40,3)[1].berry,30)
assert.equal(npc(1,499,100),2)
assert.equal(npc(1,500,81),1)
assert.equal(npc(1,1500,29),4)
assert.equal(npc(2,500,66),1)
assert.equal(npc(3,500,55),0)

for(let team=0;team<4;team++){
 for(let berry=0;berry<43;berry++){
  const r=new Round(berry,team,berry+1)
  const me=r.players[0]
  const seen=new Set()
  let previous=0
  for(let f=0;f<12000&&r.phase!=='done';f++){
   if(r.number)seen.add(r.number[0])
   const hit=proximity((r.angle+r.speed)&65535,me.seat)
   r.step(r.phase==='play'&&hit===1&&previous!==1)
   previous=hit
   assert.ok(r.fill<=1000&&r.peak>=r.rpm)
  }
  assert.deepEqual([...seen],[3,2,1,0])
  assert.equal(r.phase,'done')
  assert.equal(r.fill,1000)
  assert.equal(r.speed,0)
  assert.ok(me.scores[0]>0)
  assert.deepEqual(me.scores.slice(1),[0,0])
  for(const p of r.players)assert.ok(p.scores.some(Boolean))
  if(team===3)assert.deepEqual(r.players[1].scores.slice(1),[0,0])
 }
}
console.log('172 rounds, all seats, berries and opponent teams passed')
