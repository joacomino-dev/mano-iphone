// «Personas» on the native page of the browser tests: the drawn people of src/facesDemo.ts answer for
// CocoFaces, over the photos of installAppleFixture. No picture of anybody, and not evidence of a phone.
import { build } from 'vite';
import { fileURLToPath } from 'node:url';
const path = file => fileURLToPath(new URL(file, import.meta.url));
export async function peopleFixture() {
  const [{ output }] = await build({ configFile: false, logLevel: 'error', build: { write: false, minify: false, lib: { entry: path('../src/facesDemo.ts'), formats: ['iife'], name: 'CocoFacesFixture' } },
    plugins: [{ name: 'fixture-photos', enforce: 'pre', resolveId: id => id === './library' ? '\0photos' : undefined, load: id => id === '\0photos' ? 'export const demoAssets = window.appleFixture.assets;' : undefined }] });
  return `(() => { ${output[0].code}
    const faces = CocoFacesFixture.demoFaces, cap = window.Capacitor, send = cap.nativePromise, fixture = window.appleFixture;
    cap.PluginHeaders.push({ name: 'CocoFaces', methods: [...Object.keys(faces).filter(name => name !== 'addListener').map(name => ({ name, rtype: 'promise' })), { name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' }] });
    for (const event of ['faceModel', 'veiled']) void faces.addListener(event, data => fixture.listeners?.[event]?.(data));
    // Whole photos of the same people, covered or not (window.peopleScenes): as FaceGuard does before anything leaves the phone.
    const covered = async ids => { const all = await faces.hidden({ ids }); return new Set([...all.photos, ...all.videos]); };
    let uncovered; // The one that is being seen as it is.
    const phone = async (method, args) => { fixture.calls.push({ plugin: 'PhotoLibrary', method, args });
      if (method === 'thumbnail') return { path: CocoFacesFixture.demoScene(args.id), cloud: false };
      if (args.id !== uncovered && (await covered([args.id])).size) throw Object.assign(new Error('Sale alguien con la cara tapada.'), { code: 'VEILED' });
      return method === 'prepareVideo' ? { path: '/assets/demo-video.mp4', mimeType: 'video/mp4', cached: true, bytes: 1000000 } : {}; };
    const media = ['thumbnail', 'prepareVideo', 'preview'];
    if (window.peopleScenes) cap.PluginHeaders.find(one => one.name === 'PhotoLibrary').methods.push({ name: 'prepareVideo', rtype: 'promise' });
    cap.nativePromise = async (plugin, method, args) => { if (plugin === 'PhotoLibrary' && window.peopleScenes && media.includes(method)) return phone(method, args); if (plugin !== 'CocoFaces') return send(plugin, method, args); if (method === 'glimpse') uncovered = args.id; fixture.calls.push({ plugin, method, args }); if (fixture.facesError?.[method]) throw new Error('Fixture: ' + method); return method === 'removeListener' ? undefined : faces[method](args); };
  })()`;
}
/** Photos enough for everybody to appear; none marked as a demonstration. */
export const manyPhotos = () => { const now = Date.now(); window.appleFixture.assets = Array.from({ length: 40 }, (_, i) => ({ id: `fixture-${i}`, kind: i === 9 ? 'video' : 'photo', date: now - i * 40 * 3600000 - 60000, width: 1000, height: 1500, duration: i === 9 ? 3 : 0, hasLocation: false, bytes: 1000000 + i * 20000 })); };
