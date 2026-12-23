// Browser-only contract fixture. No connection to PhotoKit or a personal library.
// This is not native-device evidence. The app and Capacitor proxy run unchanged.
export function installAppleFixture({ onboarded = true, status = 'authorized', language = 'es', video = false, resetStorage = true, nativeMedia = false, cloudOffline = false, measured = false } = {}) {
  if(resetStorage)localStorage.clear();
  localStorage.setItem('cocowash-language-v1', language);
  if (onboarded) { localStorage.setItem('cocowash-onboarding-v2', 'done'); localStorage.setItem('cocowash-filter-invite-v1', '{"opened":true}'); }
  const asset = (i) => ({ id: `fixture-${i}`, kind: 'photo', date: 1700000000000 + i * 86400000,
    width: 1000, height: 1500, duration: 0, hasLocation: false, demo: true, bytes: 1000000 });
  const fixture = window.appleFixture = { status, assets: video ? [{...asset(0),kind:'video',width:1500,height:1000,duration:2}] : [asset(0), asset(1), asset(2)], calls: [], deleteMode: 'cancel' };
  fixture.emit = (event, data) => fixture.listeners[event](data);
  if(nativeMedia)fixture.assets=fixture.assets.map(a=>({...a,demo:false}));
  fixture.thumbnailMode=cloudOffline?'offline':'online';
  window.webkit = { messageHandlers: { bridge: { postMessage() { throw new Error('Real native bridge forbidden'); } } } };
  const methods = ['authorize','permissionStatus','assets','libraryVersion','thumbnail','diagnostic','haptic','place','sizes','classify',
    'cancelClassify','analyze','cancelAnalysis','deleteAssets','albums','createAlbum','addToAlbum','favorite',
    'cancelThumbnailPreparation','cacheThumbnails','cancelVideoPreparation','releasePreparedVideos','metadata','manageLimitedAccess','preview','share','shareMany','openSettings','openLink'];
  const storeMethods = ['status','catalog','buy','restore','prepare','askTracking','show','hide','privacy'];
  window.Capacitor = {
    PluginHeaders: [ { name: 'PhotoLibrary', methods: [...methods.map(name => ({ name, rtype: 'promise' })), {name:'addListener',rtype:'callback'}, {name:'removeListener',rtype:'promise'}] },
      { name: 'CocoMonetization', methods: [...storeMethods.map(name => ({ name, rtype: 'promise' })), {name:'addListener',rtype:'callback'}, {name:'removeListener',rtype:'promise'}] } ],
    // Listeners by event: a test plays the native side with fixture.emit(event, data).
    nativeCallback(plugin, method, options, callback) { if (method === 'addListener') (fixture.listeners ||= {})[options.eventName] = callback; return Promise.resolve({ remove: async () => {} }); },
    async nativePromise(plugin, method, args) {
      fixture.calls.push({ plugin, method, args });
      if (plugin === 'CocoMonetization') {
        if(method==='catalog'&&fixture.catalogError)throw new Error('Fixture: catalog unavailable');
        if(method==='restore'&&fixture.restoreError)throw new Error('Fixture: restore unavailable');
        if(method==='buy') {
          if(fixture.purchaseError)throw new Error('Fixture: purchase failed');
          const outcome=fixture.purchaseOutcome??'cancelled';
          if(outcome==='purchased'&&args.id!=='work.joaquin.mano.coffee')fixture.adFree=true;
          return {adFree:fixture.adFree??true,products:fixture.products??[],outcome};
        }
        // Apple's tracking question (1.1): set trackingStatus 'notDetermined' to see CocoWash's explainer first;
        // trackingAnswer is what the person picks in Apple's alert.
        if(method==='prepare'&&fixture.trackingStatus==='notDetermined')return { ready: false, askTracking: true };
        if(method==='askTracking'){ if(fixture.trackingStatus==='notDetermined')fixture.trackingStatus=fixture.trackingAnswer??'denied'; return { asked: fixture.trackingStatus!=='notDetermined', allowed: fixture.trackingStatus==='authorized' }; }
        return { adFree: fixture.adFree ?? true, expires: fixture.expires, products: fixture.products ?? [], ready: fixture.adReady ?? false, shown: fixture.adReady ?? false };
      }
      switch (method) {
        case 'permissionStatus': {
          const status=fixture.status;
          if(fixture.holdPermission)return new Promise(resolve=>(fixture.pendingPermissions ||= []).push(()=>resolve({status})));
          return {status};
        }
        case 'authorize': return { status: fixture.status };
        case 'assets': {
          const snapshot = {status: fixture.status, assets: structuredClone(fixture.assets), ...(fixture.version === undefined ? {} : {version: fixture.version})};
          if(fixture.holdAssets) return new Promise(resolve => (fixture.pendingAssets ||= []).push(() => resolve({...snapshot,status:fixture.status})));
          return snapshot;
        }
        // Photos change counter (iOS PHPhotoLibraryChangeObserver); absent unless a test sets it.
        case 'libraryVersion': return fixture.version === undefined ? {} : { version: fixture.version };
        case 'sizes': return { sizes: measured ? Object.fromEntries(args.ids.map(id=>[id,1000000])) : {} };
        case 'thumbnail': {
          if(fixture.thumbnailMode==='offline')throw Object.assign(new Error(args.network?'Fixture: network unavailable':'Fixture: asset in iCloud'),{code:args.network?'NETWORK_ERROR':'IN_CLOUD'});
          return {path:'/assets/demo/postcard-1.svg',cloud:false};
        }
        // classifyMs: how long Vision takes per call, to see the analysis under way.
        case 'classify': if(fixture.classifyMs)await new Promise(resolve=>setTimeout(resolve,fixture.classifyMs)); return { results: measured ? Object.fromEntries(args.ids.map(id=>[id,{text:0,lines:0,faces:0,sharp:100,luma:.5}])) : {}, skipped: 0, cancelled: false };
        case 'analyze': {
          const result=structuredClone(fixture.analysisResult??{groups:[],skipped:0,cancelled:false});
          if(fixture.holdAnalysis)return new Promise(resolve=>(fixture.pendingAnalyses ||= []).push(()=>resolve(result)));
          return result;
        }
        case 'albums': return { albums: [{id:'fixture-album',title:'Fixture'}] };
        case 'createAlbum': {
          if(fixture.albumError)throw new Error('Fixture: album creation failed');
          return {album:{id:'fixture-created-album',title:args.title},added:args.ids.length};
        }
        case 'favorite': {
          if(fixture.holdFavorite)await new Promise(resolve=>(fixture.pendingFavorites ||= []).push(resolve));
          if(fixture.favoriteError)throw new Error('Fixture: Photos favorite failed');
          if(fixture.favoriteCancel)throw Object.assign(new Error('Cancelado'),{code:'CANCELLED'});
          fixture.assets=fixture.assets.map(a=>args.ids.includes(a.id)?{...a,favorite:args.value}:a);
          return { missing: [] };
        }
        case 'deleteAssets': {
          if(fixture.holdDelete)await new Promise(resolve=>(fixture.pendingDeletes ||= []).push(resolve));
          if (fixture.deleteMode === 'cancel') throw Object.assign(new Error('Cancelado'), {code:'CANCELLED'});
          if (fixture.deleteMode === 'error') throw new Error('Fixture: Photos failed');
          const deleted = fixture.deleteMode === 'partial' ? args.ids.slice(0,1) : args.ids;
          fixture.assets = fixture.assets.filter(a => !deleted.includes(a.id));
          return { deleted };
        }
        default: return {};
      }
    }
  };
}
