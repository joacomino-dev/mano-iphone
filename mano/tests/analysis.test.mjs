import test from 'node:test';import assert from 'node:assert/strict';
import {analysisOf,steady} from '../src/analysis.ts';
const stages=(alike,weights,clean,contents,faces,total=1000)=>[['alike',alike],['weights',weights],['clean',clean],['contents',contents],['faces',faces]].map(([name,left])=>({name,left,total}));
test('one ring for everything: it is on until the last face, and says what goes now',()=>{
 assert.equal(analysisOf(stages(0,0,0,0,0)),undefined);assert.equal(analysisOf([]),undefined);
 const start=analysisOf(stages(1000,1000,1000,1000,1000));assert.equal(start.share,0);assert.equal(start.now.name,'alike');
 const only=analysisOf(stages(0,0,0,0,1000));assert.equal(only.now.name,'faces');assert.ok(only.share>.4&&only.share<.6,'faces are about half of the work');
 const last=analysisOf(stages(0,0,0,0,1));assert.ok(last.share>.99&&last.share<1);
 // Personas on screen: faces go ahead, and that is what it says.
 assert.equal(analysisOf(stages(0,0,500,0,900),'faces').now.name,'faces');assert.equal(analysisOf(stages(0,0,500,0,0),'faces').now.name,'clean');
});
test('without faces the ring still fills, and a phone without them does not wait for them',()=>{
 const some=stages(0,0,500,0,0).filter(one=>one.name!=='faces');assert.ok(analysisOf(some).share>.7);
 assert.equal(analysisOf([{name:'faces',left:0,total:0}]),undefined);
});
test('it never goes back while it is on, never looks finished, and starts again afterwards',()=>{
 let shown=0;shown=steady(shown,analysisOf(stages(0,0,200,0,1000)));const before=shown;
 shown=steady(shown,analysisOf(stages(0,0,900,0,1000)));assert.equal(shown,before);
 assert.equal(steady(.5,analysisOf(stages(0,0,0,0,.001))),.99);assert.equal(steady(.99,undefined),0);
});
