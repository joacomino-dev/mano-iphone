import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, initialFilter, decide, undo, restore, eligible, nextHand, nextSessionHand, reviewedCount, reconcileLibrary, libraryFingerprint, matchesDate, validateRecordState, normalizeFilter, filterScope, pileCount, filterChanged } from '../src/domain.ts';
const photo=(id,date=0)=>({id,kind:'photo',date,width:100,height:150,duration:0});
test('discard is only a reversible queue, not removal',()=>{const s=decide(initialState(),['a','b','a'],'discard',0);assert.deepEqual(s.pending,['a','b']);assert.deepEqual(s.removed,[]);assert.deepEqual(undo(s),initialState());});
test('keep waits a week, then returns; second keep advances seal and undo restores it',()=>{const s=decide(initialState(),['a'],'keep',100);assert.equal(eligible([photo('a')],s,initialFilter,101).length,0);assert.equal(eligible([photo('a')],s,initialFilter,100+7*86400000).length,1);const twice=decide(s,['a'],'keep',200);assert.equal(twice.marks.a.level,2);assert.deepEqual(undo(twice),s);});
test('unmarked photos precede high seals under every order',()=>{const s=decide(initialState(),['old'],'keep',0);for(const order of ['random','newest','oldest'])assert.equal(eligible([photo('old',100),photo('new')],s,{...initialFilter,order,includeWaiting:true})[0].id,'new');});
test('explicit seal filter can inspect waiting assets; favorites always excluded',()=>{let s=decide(initialState(),['a','b'],'keep',0);s=decide(s,['b'],'favorite',1);assert.deepEqual(eligible([photo('a'),photo('b')],s,{...initialFilter,seal:1},2).map(x=>x.id),['a']);});
test('recovered photo cannot be discarded again by undoing another decision',()=>{let s=decide(initialState(),['a','b'],'discard',0);s=restore(s,'a');assert.deepEqual(s.pending,['b']);s=decide(s,['c'],'keep',1);s=undo(s);assert.deepEqual(s.pending,['b']);assert.deepEqual(undo(s).pending,[]);});
test('seal caps at five and survives JSON without Infinity becoming null',()=>{let s=initialState();for(let i=0;i<12;i++)s=decide(s,['a'],'keep',i);assert.equal(s.marks.a.level,5);const saved=JSON.parse(JSON.stringify(s));assert.equal(saved.marks.a.due,Number.MAX_SAFE_INTEGER);assert.equal(eligible([photo('a')],saved,initialFilter).length,0);});
test('legacy seals migrate in the record, undo, and explicit seal filter', () => {
  const record = initialState();
  for (const level of [4, 5, 6, 7, 8]) record.marks[String(level)] = { level, keptAt: 0, due: 60 * 86400000 };
  const state = validateRecordState(decide(record, ['8'], 'keep', 10));
  const assets = Object.keys(record.marks).map(id => photo(id));
  const filter = normalizeFilter({ ...initialFilter, order: 'oldest', seal: 8, includeWaiting: true });
  assert.deepEqual(eligible(assets, state, filter, 1).map(asset => asset.id), ['5', '6', '7', '8']);
  assert.deepEqual(eligible(assets, state, { ...initialFilter, includeWaiting: true }, 1).map(asset => asset.id), ['4']);
  assert.equal(eligible(assets, state, initialFilter, 60 * 86400000 - 1).length, 0);
  assert.equal(eligible(assets, state, initialFilter, 60 * 86400000).length, 1);
  assert.equal(undo(state).marks['8'].level, 5);
  assert.equal(undo(state).marks['8'].due, Number.MAX_SAFE_INTEGER);
});
test('hands only contain the first visual group and support individual mode',()=>{const q=[{...photo('a'),group:'x'},{...photo('b'),group:'y'},{...photo('c'),group:'x'}];assert.deepEqual(nextHand(q,true).map(x=>x.id),['a','c']);assert.equal(nextHand(q,false).length,1);});
test('repeated seed gives stable random order; media filter applies',()=>{const a=Array.from({length:20},(_,i)=>photo(`asset-${i}`,i));assert.deepEqual(eligible(a,initialState(),{...initialFilter,order:'random'},0,98),eligible(a,initialState(),{...initialFilter,order:'random'},0,98));assert.equal(eligible(a,initialState(),{...initialFilter,media:'video'}).length,0);});
test('progress counts every decided asset once, including kept images, and undo restores it',()=>{const a=[photo('a'),photo('b')];let s=decide(initialState(),['a'],'keep',0);assert.equal(reviewedCount(a,s),1);s=decide(s,['a'],'keep',1);assert.equal(reviewedCount(a,s),1);s=decide(s,['b'],'discard',2);assert.equal(reviewedCount(a,s),2);s=undo(s);assert.equal(reviewedCount(a,s),1);});
test('authoritative native refresh makes a Photos-restored asset eligible again',()=>{const a=[photo('restored')];let s={...initialState(),removed:['restored','still-deleted'],favorites:['restored','still-favorite']};assert.equal(eligible(a,s,initialFilter).length,0);s=reconcileLibrary(s,a);assert.deepEqual(s.removed,['still-deleted']);assert.deepEqual(s.favorites,['still-favorite']);assert.equal(eligible(a,s,initialFilter).length,1);});
test('analysis fingerprint is order independent and changes for additions and edits',()=>{const a=[photo('a'),photo('b')];assert.equal(libraryFingerprint(a),libraryFingerprint([...a].reverse()));assert.notEqual(libraryFingerprint(a),libraryFingerprint([...a,photo('c')]));assert.notEqual(libraryFingerprint(a),libraryFingerprint([{...a[0],modified:123},a[1]]));});

test('session shows one ungrouped asset and handles an empty library',()=>{
  assert.deepEqual(nextSessionHand([],initialState()),[]);
  assert.deepEqual(nextSessionHand([photo('a')],initialState()).map(a=>a.id),['a']);
});

test('session bundles only eligible members of its first explicit visual group, capped at five',()=>{
  const grouped=Array.from({length:9},(_,i)=>({...photo(`g-${i}`,i),group:'visual-x'}));
  const state={...decide(initialState(),['g-2'],'keep',0),pending:['g-3'],favorites:['g-4'],removed:['g-5']};
  const assets=[...grouped,{...photo('other',20),group:'visual-y'}];
  const hand=nextSessionHand(assets,state,{...initialFilter,order:'oldest'},1,20);
  assert.deepEqual(hand.map(a=>a.id),['g-0','g-1','g-6','g-7','g-8']);
  assert.equal(nextSessionHand(grouped,initialState(),{...initialFilter,order:'oldest'},1).length,5);
  assert.deepEqual(nextSessionHand(grouped,state,{...initialFilter,order:'oldest',seal:1},1).map(a=>a.id),['g-2']);
});

test('same date never creates a visual bundle, including demo assets',()=>{
  const assets=[{...photo('a',100),demo:true},{...photo('b',100),demo:true},photo('c',101)];
  assert.deepEqual(nextSessionHand(assets,initialState(),{...initialFilter,order:'oldest'},100).map(a=>a.id),['a']);
});

test('session keeps unmarked priority and respects configurable chronological order',()=>{
  const state=decide(initialState(),['marked'],'keep',0);
  const assets=[photo('marked',100),photo('unmarked-old',1),photo('unmarked-new',50)];
  for(const order of ['random','oldest','newest']){
    assert.notEqual(nextSessionHand(assets,state,{...initialFilter,order,includeWaiting:true},1,8)[0].id,'marked');
  }
  assert.equal(nextSessionHand(assets,state,{...initialFilter,order:'oldest'},1)[0].id,'unmarked-old');
  assert.equal(nextSessionHand(assets,state,{...initialFilter,order:'newest'},1)[0].id,'unmarked-new');
});

test('9.8 session defaults to random; chronological on request; random stays deterministic per seed and media filters',()=>{
  const assets=Array.from({length:30},(_,i)=>photo(`asset-${i}`,i));
  assert.equal(initialFilter.order,'random');
  assert.equal(nextSessionHand(assets,initialState(),{...initialFilter,order:'oldest'},0,98)[0].id,'asset-0');
  assert.deepEqual(nextSessionHand(assets,initialState(),undefined,0,98),nextSessionHand(assets,initialState(),undefined,0,98));
  const random={...initialFilter,order:'random'};
  const selected=nextSessionHand(assets,initialState(),random,0,98);
  assert.deepEqual(selected,nextSessionHand(assets,initialState(),random,0,98));
  assert.equal(selected[0].id,eligible(assets,initialState(),random,0,98)[0].id);
  assert.ok(new Set([1,2,98,101].map(seed=>nextSessionHand(assets,initialState(),random,0,seed)[0].id)).size>1);
  assert.deepEqual(nextSessionHand(assets,initialState(),{...initialFilter,media:'video'},0,98),[]);
});

test('date presets use creation milliseconds and include rolling boundaries without future dates',()=>{
  const now=Date.UTC(2026,9,29,12); const day=86400000;
  for(const [dateRange,days] of [['24h',1],['7d',7],['30d',30]]){
    const filter={...initialFilter,dateRange};
    assert.equal(matchesDate(now-days*day,filter,now),true);
    assert.equal(matchesDate(now-days*day-1,filter,now),false);
    assert.equal(matchesDate(now,filter,now),true); assert.equal(matchesDate(now+1,filter,now),false);
    assert.deepEqual(eligible([{...photo('old',now-days*day-1),modified:now},photo('new',now)],initialState(),filter,now).map(a=>a.id),['new']);
  }
  assert.equal(matchesDate(0,initialFilter,now),true);
});

test('custom dates include the complete local final day and reject invalid or reversed ranges',()=>{
  const f={...initialFilter,dateRange:'custom',from:'2026-10-01',to:'2026-10-02'};
  assert.equal(matchesDate(new Date(2026,9,1).getTime()-1,f),false);
  assert.equal(matchesDate(new Date(2026,9,1).getTime(),f),true);
  assert.equal(matchesDate(new Date(2026,9,3).getTime()-1,f),true);
  assert.equal(matchesDate(new Date(2026,9,3).getTime(),f),false);
  assert.equal(matchesDate(new Date(2026,9,2).getTime(),{...f,from:'2026-10-03'}),false);
  assert.equal(matchesDate(0,{...f,from:'2026-02-30'}),false);
  assert.equal(matchesDate(0,{...f,to:'2026-1-2'}),false);
});

test('custom end uses next local midnight across spring and fall DST changes',()=>{
  const previous=process.env.TZ; process.env.TZ='America/New_York';
  try{
    for(const [day,next,expectedHours] of [['2026-03-08','2026-03-09',23],['2026-11-01','2026-11-02',25]]){
      const start=new Date(`${day}T00:00:00`).getTime(); const end=new Date(`${next}T00:00:00`).getTime();
      assert.equal((end-start)/3600000,expectedHours);
      const filter={...initialFilter,dateRange:'custom',from:day,to:day};
      assert.equal(matchesDate(start,filter),true);assert.equal(matchesDate(end-1,filter),true);assert.equal(matchesDate(end,filter),false);
    }
    process.env.TZ='America/Santiago';
    const nextMidnight=new Date('2026-09-07T00:00:00').getTime();
    const midnightShift={...initialFilter,dateRange:'custom',from:'2026-09-06',to:'2026-09-06'};
    assert.equal(matchesDate(nextMidnight-1,midnightShift),true);
    assert.equal(matchesDate(nextMidnight,midnightShift),false);
  }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});

test('history retains thirty whole decisions with cloned hand context for exact undo restoration',()=>{
  let state=initialState(); const context={handIds:['b','a'],rotated:['a'],selected:['b'],group:'x',filter:{...initialFilter,media:'video'}};
  for(let i=0;i<32;i++)state=decide(state,[`a${i}`],'keep',i,context);
  assert.equal(state.history.length,30); assert.equal(state.history[0].at,2);
  context.handIds.reverse();context.rotated.push('b');context.filter.media='photo';
  const last=state.history.at(-1);assert.deepEqual(last.context.handIds,['b','a']);assert.deepEqual(last.context.rotated,['a']);assert.equal(last.context.filter.media,'video');
  state=undo(state);assert.equal(state.marks.a31,undefined);assert.equal(state.history.length,29);
  for(let i=0;i<29;i++)state=undo(state);
  assert.ok(state.marks.a0);assert.ok(state.marks.a1);assert.equal(state.history.length,0);
});

test('legacy record validation trims history without mutating original or losing decisions',()=>{
  let state=initialState();for(let i=0;i<12;i++)state=decide(state,[`a${i}`],'keep',i);
  const legacy={...state,history:[...state.history,...state.history]};
  const result=validateRecordState(legacy);assert.equal(result.history.length,24);assert.equal(Object.keys(result.marks).length,12);assert.equal(legacy.history.length,24);
  assert.equal(validateRecordState({...state,marks:null}),null);
  assert.equal(validateRecordState({...state,favorites:{}}),null);
  assert.equal(validateRecordState({...state,marks:{bad:{level:99,due:1,keptAt:0}}}),null);
});
// «Favoritas» set and the heart that takes items out of Favorites (decision bar, 0.8).
const favs={...initialFilter,kinds: ['favorites']};
test('favourites stay out of the general pile and are the only thing in «Favoritas»',()=>{const a=[photo('a',1),photo('f',2)];const s=decide(initialState(),['f'],'favorite',0);assert.deepEqual(eligible(a,s,initialFilter).map(x=>x.id),['a']);assert.deepEqual(eligible(a,s,favs).map(x=>x.id),['f']);assert.equal(filterScope(a,s,favs).total,1);assert.equal(filterScope(a,s,initialFilter).total,1);assert.equal(pileCount(a,s,favs),1);});
test('unfavorite returns the item to the general pile and undo puts it back',()=>{const a=[photo('f')];const fav=decide(initialState(),['f'],'favorite',0);const out=decide(fav,['f'],'unfavorite',1);assert.deepEqual(out.favorites,[]);assert.deepEqual(eligible(a,out,initialFilter).map(x=>x.id),['f']);assert.equal(out.history.at(-1).action,'unfavorite');const back=undo(out);assert.deepEqual(back.favorites,['f']);assert.equal(eligible(a,back,initialFilter).length,0);});
test('favourites are never queued for deletion nor un-favourited when they are not favourites',()=>{const s=decide(initialState(),['f'],'favorite',0);assert.equal(decide(s,['f'],'discard',1),s);assert.equal(decide(s,['f'],'favorite',1),s);const plain=initialState();assert.equal(decide(plain,['x'],'unfavorite',1),plain);});
test('keeping a favourite in «Favoritas» seals it: it rests there and stays a favourite',()=>{const a=[photo('f')];let s=decide(initialState(),['f'],'favorite',0);s=decide(s,['f'],'keep',1);assert.equal(s.marks.f.level,1);assert.deepEqual(s.favorites,['f']);assert.equal(eligible(a,s,favs,2).length,0);assert.equal(eligible(a,s,favs,1+7*86400000).length,1);});
test('native refresh: Photos favourites join the record, a returned item without the flag leaves it',()=>{const s=reconcileLibrary({...initialState(),favorites:['was','gone']},[{...photo('was')},{...photo('p'),favorite:true}]);assert.deepEqual([...s.favorites].sort(),['gone','p']);});
test('a saved history with unfavorite survives validation',()=>{const s=decide(decide(initialState(),['f'],'favorite',0),['f'],'unfavorite',1);assert.equal(validateRecordState(JSON.parse(JSON.stringify(s))).history.at(-1).action,'unfavorite');});
test('Favoritas counts every favourite (Photos and app), never in the general pile', async()=>{
  const { favoritesTotal, pileCount } = await import('../src/domain.ts');
  const lib=[{...photo('n1'),favorite:true},{...photo('n2'),favorite:true},photo('a1'),photo('x'),{...photo('v'),kind:'video',favorite:true}];
  let s=reconcileLibrary(initialState(),lib);            // n1, n2, v from Photos
  s=decide(s,['a1'],'favorite',0);                        // one made in the app
  s=decide(s,['n1'],'keep',0);                            // a kept favourite waits in the pile...
  const fav={...initialFilter,kinds: ['favorites']};
  assert.equal(favoritesTotal(lib,s,fav,1),4);            // ...but still counts as a favourite
  assert.equal(favoritesTotal(lib,s,{...fav,media:'photo'},1),3);
  assert.deepEqual(eligible(lib,s,initialFilter,1).map(a=>a.id),['x']);
  assert.equal(pileCount(lib,s,initialFilter,1),1);
  // Next enumeration: Photos now also flags a1 (the app wrote it there); n2 was unfavourited in Photos.
  s=reconcileLibrary(s,lib.map(a=>a.id==='n2'?{...a,favorite:false}:a.id==='a1'?{...a,favorite:true}:a));
  assert.equal(favoritesTotal(lib,s,fav,1),3);
});

test('filters off: whole library in time order from startAt, seals ignored; the chosen filters are kept', async () => {
  const { effectiveFilter, eligible, initialFilter: base, initialState: fresh } = await import('../src/domain.ts');
  const day = 86400000, assets = [0, 1, 2, 3, 4].map(i => ({ id: `a${i}`, kind: i === 2 ? 'video' : 'photo', date: 1000 + i * day, width: 1, height: 1, duration: 0 }));
  const chosen = { ...base, media: 'video', order: 'random' };
  const state = { ...fresh(), marks: { a1: { level: 2, due: 0, keptAt: 0 } } };
  assert.deepEqual(eligible(assets, state, effectiveFilter(chosen)).map(a => a.id), ['a2'], 'on: the chosen filters');
  const off = effectiveFilter({ ...chosen, off: true });
  assert.equal(off.media, 'all'); assert.equal(off.order, 'oldest');
  assert.deepEqual(eligible(assets, state, off).map(a => a.id), ['a0', 'a1', 'a2', 'a3', 'a4'], 'off: time order, the sealed a1 in its place');
  assert.deepEqual(eligible(assets, state, effectiveFilter({ ...chosen, off: true, startAt: assets[3].date })).map(a => a.id), ['a3', 'a4', 'a0', 'a1', 'a2'], 'from a photo, then wrapping');
});
test('«Revisar en orden desde aquí» leads with that photo even sealed, waiting, favourite or marked; never a deleted one', async () => {
  const { effectiveFilter, eligible, initialFilter: base, initialState: fresh, decide: choose } = await import('../src/domain.ts');
  const day = 86400000, assets = [0, 1, 2, 3].map(i => ({ id: `a${i}`, kind: 'photo', date: 1000 + i * day, width: 1, height: 1, duration: 0 }));
  let state = choose(fresh(), ['a1'], 'keep', 0);for (let i = 0; i < 6; i++) state = choose(state, ['a1'], 'keep', i + 1);
  state = choose(state, ['a2'], 'favorite', 9); state = choose(state, ['a3'], 'discard', 10);
  for (const id of ['a1', 'a2', 'a3']) {
    const pile = eligible(assets, state, effectiveFilter({ ...base, off: true, startAt: assets[Number(id[1])].date, startId: id }), 20).map(a => a.id);
    assert.equal(pile[0], id, `${id} leads`);
  }
  const gone = { ...state, removed: ['a1'] };
  assert.notEqual(eligible(assets, gone, effectiveFilter({ ...base, off: true, startId: 'a1' }), 20)[0]?.id, 'a1', 'a deleted photo never comes back');
});

test('«Personas» as a filter: everybody chosen has to be in the photo, and it survives a restart', () => {
  const photo = (id, who) => ({ id, kind: 'photo', date: 1, width: 10, height: 10, duration: 0, ...(who ? { who } : {}) });
  const assets = [photo('1', ['ana']), photo('2', ['ana', 'luis']), photo('3', ['luis']), photo('4')], filter = { ...initialFilter, order: 'oldest' };
  const ids = who => eligible(assets, initialState(), { ...filter, who }, 5).map(a => a.id).sort();
  assert.deepEqual(ids(['ana']), ['1', '2']); assert.deepEqual(ids(['ana', 'luis']), ['2']); assert.deepEqual(ids([]), ['1', '2', '3', '4']); assert.deepEqual(ids(undefined), ['1', '2', '3', '4']);
  assert.deepEqual(normalizeFilter({ ...filter, who: ['ana', 'ana', 3, ''] }).who, ['ana']); assert.equal('who' in normalizeFilter({ ...filter, who: 'ana' }), false);
  assert.equal(filterChanged({ ...initialFilter, who: ['ana'] }), true); assert.equal(filterChanged({ ...initialFilter, who: [] }), false);
  assert.equal(filterScope(assets, initialState(), { ...filter, who: ['luis'] }, 5).total, 2);
});
