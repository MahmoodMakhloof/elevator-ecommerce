'use client'

import { useEffect, useRef, useState } from 'react'
import type { GuideZone } from '@/content/guides/types'
import { HoistwayDrawing } from './HoistwayDrawing'

// The illustration intentionally omits installation dimensions and wiring.
export default function ElevatorModel({
  selected,
  zone = null,
}: {
  selected: string
  zone?: GuideZone | null
}) {
  const mount = useRef<HTMLDivElement>(null)
  const select = useRef<(key: string) => void>(() => {})
  const reset = useRef<() => void>(() => {})
  const [ready, setReady] = useState(false)
  useEffect(() => {
    select.current(selected)
  }, [selected])
  useEffect(() => {
    let disposed = false
    let cleanup = () => {}
    async function init() {
      const THREE = await import('three')
      const { OrbitControls } =
        await import('three/examples/jsm/controls/OrbitControls.js')
      if (disposed || !mount.current) return
      const host = mount.current
      let renderer: InstanceType<typeof THREE.WebGLRenderer>
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      } catch {
        return
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
      renderer.setClearColor(0x0c1524, 1)
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
      camera.position.set(10, 7.5, 14)
      const controls = new OrbitControls(camera, renderer.domElement)
      controls.target.set(0, 3.2, 0)
      controls.enableZoom = false
      controls.enablePan = false
      controls.minPolarAngle = 0.35
      controls.maxPolarAngle = Math.PI / 1.9
      host.appendChild(renderer.domElement)
      renderer.domElement.setAttribute(
        'aria-label',
        'نموذج مصعد ثلاثي الأبعاد؛ اسحب للتدوير. شرح الأجزاء متاح بالأزرار المجاورة.',
      )
      renderer.domElement.setAttribute('role', 'img')
      // Preserve vertical page scrolling on touch screens.
      renderer.domElement.style.touchAction = 'pan-y'
      scene.add(new THREE.AmbientLight(0xffffff, 2.1))
      const light = new THREE.DirectionalLight(0xc5deff, 4)
      light.position.set(4, 8, 6)
      scene.add(light)
      const rim = new THREE.DirectionalLight(0xffbd64, 3)
      rim.position.set(-5, 4, -3)
      scene.add(rim)
      const materials: {
        key: string
        material: InstanceType<typeof THREE.MeshStandardMaterial>
        color: number
      }[] = []
      function mesh(
        geometry:
          | InstanceType<typeof THREE.BoxGeometry>
          | InstanceType<typeof THREE.CylinderGeometry>
          | InstanceType<typeof THREE.TorusGeometry>,
        x: number,
        y: number,
        z: number,
        color: number,
        key = 'frame',
      ) {
        const material = new THREE.MeshStandardMaterial({
          color,
          metalness: 0.55,
          roughness: 0.33,
        })
        const item = new THREE.Mesh(geometry, material)
        item.position.set(x, y, z)
        scene.add(item)
        materials.push({ key, material, color })
        return item
      }
      const box = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        c: number,
        k?: string,
      ) => mesh(new THREE.BoxGeometry(w, h, d), x, y, z, c, k)
      box(0, 0, 0, 4.3, 0.18, 3.2, 0x33465d)
      for (const x of [-1.65, 1.65])
        for (const z of [-1, 1]) box(x, 3.2, z, 0.1, 6.4, 0.1, 0x425870)
      for (const x of [-1.1, 1.1])
        box(x, 3.1, 0, 0.07, 6, 0.12, 0xbed0e0, 'rails')
      box(0, 6.35, 0, 3.5, 0.17, 2.2, 0x526781)
      // Open shell, two door leaves and a separate rear counterweight.
      box(0, 2.15, 0, 2.05, 0.13, 1.65, 0xa6bacc, 'cabin')
      box(0, 4.05, 0, 2.05, 0.12, 1.65, 0xa6bacc, 'cabin')
      box(-0.99, 3.1, 0, 0.08, 1.9, 1.65, 0x71849b, 'cabin')
      box(0.99, 3.1, 0, 0.08, 1.9, 1.65, 0x71849b, 'cabin')
      box(0, 3.1, -0.79, 2, 1.9, 0.06, 0x71849b, 'cabin')
      for (const x of [-0.46, 0.46])
        box(x, 3.1, 0.8, 0.88, 1.85, 0.06, 0xc4d3e0, 'doors')
      for (let i = 0; i < 8; i++)
        box(0, 1.6 + i * 0.21, -1.1, 1.15, 0.17, 0.2, 0x7b8ca0, 'ropes')
      for (const x of [-0.32, -0.1, 0.12, 0.34]) {
        box(x, 5.4, 0.03, 0.024, 2.6, 0.024, 0xd2dae2, 'ropes')
        box(x, 4.94, -1.07, 0.024, 3.52, 0.024, 0xd2dae2, 'ropes')
        const arc = mesh(new THREE.TorusGeometry(0.55, 0.012, 6, 32, Math.PI), x, 6.7, -0.52, 0xd2dae2, 'ropes')
        arc.rotation.y = Math.PI / 2
      }
      const wheel = mesh(
        new THREE.CylinderGeometry(0.53, 0.53, 0.8, 40),
        0,
        6.7,
        -0.52,
        0xe1a44f,
        'traction',
      )
      wheel.rotation.z = Math.PI / 2
      const motor = mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.8, 32),
        -0.7,
        6.7,
        -0.52,
        0x657c96,
        'traction',
      )
      motor.rotation.z = Math.PI / 2
      box(-1.7, 4.8, -0.3, 0.5, 0.85, 0.6, 0x60809d, 'control')
      for (let i = 0; i < 3; i++)
        box(-1.7, 5.03 - i * 0.18, 0.015, 0.3, 0.05, 0.025, 0x52c4bd, 'control')
      for (const x of [-0.65, 0.65])
        mesh(
          new THREE.CylinderGeometry(0.12, 0.17, 0.4, 16),
          x,
          0.3,
          0,
          0xd8a04a,
          'frame',
        )
      const render = () => {
        if (!disposed) renderer.render(scene, camera)
      }
      const resize = () => {
        const w = host.clientWidth,
          h = host.clientHeight
        if (!w || !h) return
        renderer.setSize(w, h)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        render()
      }
      select.current = (key) => {
        materials.forEach((m) => {
          m.material.color.setHex(m.key === key ? 0xf1b755 : m.color)
          m.material.emissive.setHex(m.key === key ? 0x553000 : 0)
        })
        render()
      }
      reset.current = () => {
        camera.position.set(10, 7.5, 14)
        controls.target.set(0, 3.2, 0)
        controls.update()
        render()
      }
      controls.addEventListener('change', render)
      const observer = new ResizeObserver(resize)
      observer.observe(host)
      const lost = (event: Event) => {
        event.preventDefault()
        setReady(false)
      }
      renderer.domElement.addEventListener('webglcontextlost', lost)
      controls.update()
      resize()
      setReady(true)
      cleanup = () => {
        observer.disconnect()
        controls.dispose()
        renderer.domElement.removeEventListener('webglcontextlost', lost)
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose()
            const mats = Array.isArray(o.material) ? o.material : [o.material]
            mats.forEach((m) => m.dispose())
          }
        })
        renderer.dispose()
        renderer.domElement.remove()
        select.current = () => {}
        reset.current = () => {}
      }
    }
    init().catch(() => {
      /* Static illustration and text remain available. */
    })
    return () => {
      disposed = true
      cleanup()
    }
  }, [])
  // Selection can be made while the renderer is loading.
  useEffect(() => {
    if (ready) select.current(selected)
  }, [ready, selected])
  return (
    <div className="relative h-[360px] overflow-hidden rounded-xl bg-scrim sm:h-[450px]">
      {/* Poster while three.js loads, and the fallback when WebGL is unavailable. */}
      <HoistwayDrawing
        active={zone}
        showCallouts={false}
        className={`absolute inset-0 size-full p-4 transition-opacity ${ready ? 'opacity-0' : 'opacity-100'}`}
      />
      <div
        ref={mount}
        className={`absolute inset-0 ${ready ? 'opacity-100' : 'opacity-0'}`}
      />
      <div className="absolute bottom-4 inset-x-4 flex items-center justify-between gap-2 text-xs text-scrim-foreground">
        <span>
          {ready
            ? 'اسحب لتدوير النموذج · اختر جزءاً لتتعرف عليه'
            : 'صورة توضيحية · شرح الأجزاء متاح بجانبها'}
        </span>
        {ready && (
          <button
            onClick={() => reset.current()}
            className="rounded-lg border border-scrim-foreground/30 bg-scrim px-3 py-2"
          >
            إعادة العرض
          </button>
        )}
      </div>
    </div>
  )
}
