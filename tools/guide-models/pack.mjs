// Welds and compresses one exported model (meshopt), keeping part names.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, weld, quantize, reorder, meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
const [, , src, dst] = process.argv
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(src)
const root = doc.getRoot()
for (const node of root.listNodes()) {
  // The named node stays a pure pivot: its shape hangs below it, where quantizing may rescale it.
  const mesh = node.getMesh()
  if (!mesh) continue
  node.setMesh(null).addChild(doc.createNode(`shape-${node.getName()}`).setMesh(mesh.setName('')))
  for (const p of mesh.listPrimitives()) if (p.getMaterial()?.getName() !== 'rope') { const a = p.getAttribute('TEXCOORD_0'); if (a) { p.setAttribute('TEXCOORD_0', null); p.setAttribute('TEXCOORD_0', p.getAttribute('TEXCOORD_1')); p.setAttribute('TEXCOORD_1', null) } }
}
await doc.transform(weld(), dedup({ propertyTypes: ['Accessor'] }), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 14, quantizeNormal: 10 }))
// A rope's grain runs along it (UV0, fine steps) and its shading is UV1; every other shape has its shading in UV0.
await doc.transform(quantize({ pattern: /^TEXCOORD_/, quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write(dst, doc)
