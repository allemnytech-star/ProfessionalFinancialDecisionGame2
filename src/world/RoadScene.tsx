import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html, OrbitControls, OrthographicCamera } from '@react-three/drei'
import * as THREE from 'three'
import { B, Brackets, CameraRig, Tree, usePalette, type CameraCmd, type Pal, type Provenance, type Selection } from './Scene'

/*
 * Cash Road: the vault sits beside one straight road that doubles as the 13-week timeline.
 * Money arriving queues on the west lane, money leaving on the east lane; the further a truck
 * stands from the vault, the later it is due. Crates beside the vault are the safety margin.
 */

export interface RoadTruck {
  id: string
  dir: 'in' | 'out'
  prov: Provenance
  /** days from the start of the visible week until the due date */
  days: number
  amount: string
  label: string
}

export interface RoadTick {
  key: string
  days: number
  label: string
  breach: boolean
}

export interface RoadSceneProps {
  trucks: RoadTruck[]
  ticks: RoadTick[]
  horizonDays: number
  status: 'safe' | 'watch' | 'breach'
  /** closing cash ÷ minimum buffer */
  cover: number
  vaultTitle: string
  vaultValue: string
  laneIn: string
  laneOut: string
  selected: Selection
  onSelect: (s: Selection) => void
  fog?: { label: string; onReveal: () => void } | null
  dark: boolean
  reduced: boolean
  cmd: CameraCmd
}

const ROAD_Z = 3
const LANE = { in: ROAD_Z - 0.55, out: ROAD_Z + 0.55 }
const SPAN = 24 // half-length of the timeline stretch
const GAP = 2.2 // minimum spacing between trucks in a lane

const HOME = new THREE.Vector3(6, 0, 5)
const zoomFor = (w: number, h: number) => Math.max(10, Math.min(w / 78, h / 40))

const xFor = (days: number, horizon: number, dir: 'in' | 'out') => (dir === 'in' ? -1 : 1) * (2.2 + Math.min(1, Math.max(0, days) / horizon) * SPAN)

/** Push trucks apart along their lane so labels and bodies never overlap. */
function layout(trucks: RoadTruck[], horizon: number) {
  const out = new Map<string, number>()
  for (const dir of ['in', 'out'] as const) {
    const list = trucks.filter((t) => t.dir === dir).sort((a, b) => a.days - b.days)
    let last = -Infinity
    for (const t of list) {
      const d = Math.max(Math.abs(xFor(t.days, horizon, dir)), last + GAP)
      last = d
      out.set(t.id, dir === 'in' ? -d : d)
    }
  }
  return out
}

/* ------------------------------------------------------------------ props */

function Label({ children, tone = 'dark', big }: { children: React.ReactNode; tone?: 'dark' | 'accent' | 'breach'; big?: boolean }) {
  const bg = tone === 'accent' ? 'bg-accent text-on-accent' : tone === 'breach' ? 'bg-breach text-white' : 'bg-[#232b41] text-white'
  return <div className={`pointer-events-none whitespace-nowrap font-bold shadow-pop ${bg} ${big ? 'rounded-xl px-3 py-1.5 text-center text-[11px]' : 'rounded-[9px] px-2 py-0.5 text-[10px]'}`}>{children}</div>
}

const p_dark = (pal: Pal) => pal.ground.startsWith('#12')

function useLogoTexture() {
  return useMemo(() => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b0b1a"/><stop offset="1" stop-color="#1e1b4b"/></linearGradient></defs><rect width="400" height="400" rx="88" fill="url(#g)"/><path d="M112 128h176M200 128v152" stroke="#ffffff" stroke-width="34" stroke-linecap="round"/><path d="M96 300C150 300 170 250 210 262S270 230 304 196" fill="none" stroke="#818cf8" stroke-width="14" stroke-linecap="round"/><circle cx="304" cy="196" r="14" fill="#ffffff"/></svg>'
    const tex = new THREE.TextureLoader().load(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [])
}

function Vault({ pal, status, selected, onSelect, title, value }: { pal: Pal; status: RoadSceneProps['status']; selected: boolean; onSelect: () => void; title: string; value: string }) {
  const logo = useLogoTexture()
  const wall = p_dark(pal) ? '#3a63d6' : '#4a78e6'
  const roof = status === 'breach' ? '#f08a7c' : status === 'watch' ? '#f2c26b' : '#8db0f5'
  const door = pal.accentStrong
  return (
    <group
      position={[0, 0, -0.4]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <B p={[0, 1.5, 0]} s={[6, 3, 4.3]} c={wall} />
      <B p={[0, 3.07, 0]} s={[6.08, 0.16, 4.4]} c={roof} />
      {[-1.85, 0, 1.85].map((x) => (
        <B key={x} p={[x, 0.87, 2.17]} s={[1.33, 1.74, 0.1]} c={door} />
      ))}
      {[-4.7, 4.7].map((x, i) => (
        <group key={x}>
          <B p={[x, i ? 1.08 : 1.17, -0.9]} s={[3.33, i ? 2.16 : 2.33, 3]} c={wall} />
          <B p={[x, (i ? 2.16 : 2.33) + 0.07, -0.9]} s={[3.4, 0.13, 3.07]} c={roof} />
          <B p={[x, 0.6, 0.62]} s={[1.2, 1.2, 0.06]} c={door} />
        </group>
      ))}
      <mesh position={[0, 3.16, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
        <planeGeometry args={[1.8, 1.8]} />
        <meshBasicMaterial map={logo} transparent alphaTest={0.5} />
      </mesh>
      {selected && (
        <group position={[0, 0, 0]}>
          <Brackets w={12.6} h={3.4} d={4.8} color={pal.accent} />
        </group>
      )}
      <Html position={[0, 4.4, 0]} center zIndexRange={[40, 0]}>
        <Label big tone={status === 'breach' ? 'breach' : selected ? 'accent' : 'dark'}>
          <span className="block text-[9px] font-semibold uppercase tracking-wider opacity-80">{title}</span>
          <span className="block text-sm tnum">{value}</span>
        </Label>
      </Html>
    </group>
  )
}

function Crates({ cover, pal }: { cover: number; pal: Pal }) {
  // 3 blue crates = the minimum buffer; tan crates = headroom above it, in thirds of the buffer
  const blue = Math.max(0, Math.min(3, Math.round(cover * 3)))
  const tan = Math.max(0, Math.min(9, Math.round((cover - 1) * 3)))
  const n = blue + tan
  return (
    <group position={[7.6, 0, -2.4]}>
      <B p={[1.35, 0.03, 0.9]} s={[3.9, 0.06, 3]} c={pal.curb} />
      {Array.from({ length: n }, (_, k) => {
        const i = k % 4
        const j = Math.floor(k / 4) % 3
        const layer = Math.floor(k / 12)
        return <B key={k} p={[i * 0.9, 0.3 + layer * 0.58, j * 0.9]} s={[0.74, 0.56, 0.74]} c={k < blue ? pal.accent : pal.crate} />
      })}
    </group>
  )
}

function Forklift({ pal }: { pal: Pal }) {
  return (
    <group position={[-2.6, 0, 1.6]} rotation={[0, Math.PI / 2, 0]}>
      <B p={[0, 0.37, 0]} s={[0.8, 0.47, 0.57]} c="#f5b82e" />
      <B p={[0.47, 0.63, 0]} s={[0.1, 1.07, 0.5]} c={pal.door} />
      <B p={[0.7, 0.17, 0]} s={[0.47, 0.07, 0.4]} c={pal.door} />
      <B p={[0.76, 0.4, 0]} s={[0.47, 0.4, 0.4]} c={pal.crateTop} />
    </group>
  )
}

function Truck({ pal, t, x, selected, onSelect, reduced }: { pal: Pal; t: RoadTruck; x: number; selected: boolean; onSelect: () => void; reduced: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const op = t.prov === 'uncertain' ? 0.42 : t.prov === 'expected' ? 0.72 : 1
  const cargo = t.dir === 'in' ? '#2eb2b1' : '#f08a3c'
  const z = LANE[t.dir]
  useEffect(() => {
    if (ref.current && reduced) ref.current.position.x = x
  }, [x, reduced])
  useFrame((_, dt) => {
    if (!ref.current || reduced) return
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, x, 4, dt)
  })
  // cab faces the vault
  const face = t.dir === 'in' ? 1 : -1
  return (
    <group
      ref={ref}
      position={[x, 0, z]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <group scale={[face, 1, 1]}>
        <B p={[-0.27, 0.7, 0]} s={[1.87, 0.93, 0.87]} c={pal.white} opacity={op < 1 ? op : undefined} />
        <B p={[-0.27, 1.2, 0]} s={[1.9, 0.12, 0.9]} c={cargo} opacity={op < 1 ? op : undefined} />
        <B p={[0.9, 0.57, 0]} s={[0.67, 0.73, 0.83]} c={pal.accent} opacity={op < 1 ? op : undefined} />
        <B p={[1.24, 0.72, 0]} s={[0.02, 0.26, 0.66]} c={pal.door} />
        {[
          [-0.87, 0.47],
          [-0.87, -0.47],
          [0.93, 0.47],
          [0.93, -0.47],
        ].map(([wx, wz]) => (
          <mesh key={`${wx}${wz}`} position={[wx, 0.2, wz]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.17, 12]} />
            <meshStandardMaterial color="#232b41" />
          </mesh>
        ))}
      </group>
      {t.prov === 'uncertain' && (
        <group position={[0.07, 0, 0]}>
          <Brackets w={3.2} h={1.5} d={1.2} color={pal.watch} />
        </group>
      )}
      {selected && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.35, 1.5, 40]} />
          <meshBasicMaterial color={pal.accent} side={THREE.DoubleSide} />
        </mesh>
      )}
      <Html position={[0, 2.05, 0]} center zIndexRange={selected ? [45, 41] : [30, 0]}>
        <Label tone={selected ? 'accent' : 'dark'}>
          {selected && <span className="font-semibold opacity-90">{t.label} · </span>}
          {t.dir === 'in' ? '+' : '−'}
          {t.amount}
        </Label>
      </Html>
    </group>
  )
}

function Road({ pal, ticks, horizon, laneIn, laneOut }: { pal: Pal; ticks: RoadTick[]; horizon: number; laneIn: string; laneOut: string }) {
  return (
    <group>
      <B p={[0, 0.02, ROAD_Z]} s={[110, 0.04, 2.3]} c={pal.road} />
      {Array.from({ length: 44 }, (_, i) => (
        <B key={i} p={[-54 + i * 2.5, 0.045, ROAD_Z]} s={[1.1, 0.01, 0.09]} c={pal.lane} />
      ))}
      {/* collections lane feeding the vault from the south */}
      <B p={[0, 0.025, ROAD_Z + 12.5]} s={[1.9, 0.04, 23]} c={pal.road} />
      {ticks.map((tk) => {
        const xs = [xFor(tk.days, horizon, 'in'), xFor(tk.days, horizon, 'out')]
        return xs.map((x, i) => (
          <group key={`${tk.key}${i}`} position={[x, 0, ROAD_Z + (i ? 1.35 : -1.35)]}>
            <B p={[0, 0.3, 0]} s={[0.08, 0.6, 0.08]} c={tk.breach ? pal.breach : pal.fence} />
            {i === 1 && (
              <Html position={[0, 0.85, 0]} center zIndexRange={[10, 0]}>
                <span className={`pointer-events-none whitespace-nowrap rounded px-1 text-[9px] font-semibold tnum ${tk.breach ? 'bg-breach text-white' : 'bg-surface/80 text-ink-3'}`}>{tk.label}</span>
              </Html>
            )}
          </group>
        ))
      })}
      <Html position={[-SPAN - 3.6, 0.1, LANE.in]} center zIndexRange={[10, 0]}>
        <span className="pointer-events-none whitespace-nowrap rounded-md bg-safe-soft px-1.5 py-0.5 text-[10px] font-semibold text-safe">{laneIn}</span>
      </Html>
      <Html position={[SPAN + 3.6, 0.1, LANE.out]} center zIndexRange={[10, 0]}>
        <span className="pointer-events-none whitespace-nowrap rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">{laneOut}</span>
      </Html>
    </group>
  )
}

function Flow({ reduced }: { reduced: boolean }) {
  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(({ clock }) => {
    if (reduced) return
    refs.current.forEach((m, i) => {
      if (m) m.position.z = ROAD_Z + 1.3 + ((clock.elapsedTime * 0.08 + i / 14) % 1) * 21
    })
  })
  return (
    <group>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m
          }}
          position={[0, 0.27, ROAD_Z + 1.3 + (i / 14) * 21]}
        >
          <sphereGeometry args={[0.17, 10, 8]} />
          <meshBasicMaterial color="#2eb2b1" />
        </mesh>
      ))}
    </group>
  )
}

function Fog({ pal, label, onReveal, reduced }: { pal: Pal; label: string; onReveal: () => void; reduced: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reduced) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.78 + Math.sin(clock.elapsedTime * 0.8) * 0.07
  })
  return (
    <group position={[-8.7, 0, 10.5]}>
      <mesh
        ref={ref}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.25, 0]}
        onClick={(e) => {
          e.stopPropagation()
          onReveal()
        }}
      >
        <circleGeometry args={[5, 48]} />
        <meshBasicMaterial color={pal.white} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <Html position={[0, 1, 0]} center zIndexRange={[30, 0]}>
        <button type="button" onClick={onReveal} className="whitespace-nowrap rounded-[9px] bg-[#232b41] px-2 py-0.5 text-[10px] font-bold text-white shadow-pop hover:bg-accent">
          {label}
        </button>
      </Html>
    </group>
  )
}

const TREES: [number, number][] = [
  [-10, -6],
  [-14.7, 2],
  [8.7, -7.3],
  [13.3, -2],
  [-8, 10],
  [15.3, 8.7],
  [-17.3, 6.7],
  [4, -10],
  [19.3, -6.7],
  [-19.3, -2.7],
  [5.5, 9],
  [-4.5, 13],
]
const BLOCKS: [number, number, number, number][] = [
  [16, -12, 2, 3.6],
  [22, -15, 1.6, 2.6],
  [-18, -13, 1.8, 3],
]

/* ------------------------------------------------------------------ scene */

export default function RoadScene(p: RoadSceneProps) {
  const pal = usePalette(p.dark)
  const follow = useRef<{ x: number; z: number } | null>(null)
  const following = useRef(false)
  const xs = useMemo(() => layout(p.trucks, p.horizonDays), [p.trucks, p.horizonDays])
  const selId = p.selected?.kind === 'item' ? p.selected.id : null
  useEffect(() => {
    following.current = false
    const x = selId ? xs.get(selId) : undefined
    follow.current = x === undefined ? null : { x, z: ROAD_Z }
  }, [selId, xs])

  const r = 40
  const polar = 0.98
  const az = 0.32
  const camPos: [number, number, number] = [HOME.x + r * Math.sin(polar) * Math.sin(az), r * Math.cos(polar), HOME.z + r * Math.sin(polar) * Math.cos(az)]

  return (
    <Canvas shadows flat dpr={[1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={() => p.onSelect(null)}>
      <OrthographicCamera makeDefault position={camPos} zoom={zoomFor(window.innerWidth, window.innerHeight - 64)} near={-200} far={400} />
      <OrbitControls
        makeDefault
        target={HOME}
        enableDamping
        dampingFactor={0.12}
        minPolarAngle={polar - 0.14}
        maxPolarAngle={polar + 0.06}
        minZoom={10}
        maxZoom={90}
        screenSpacePanning={false}
        mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
        onStart={() => (following.current = false)}
      />
      <CameraRig cmd={p.cmd} follow={follow} following={following} home={HOME} homeAz={az} zoomFor={zoomFor} />
      <fog attach="fog" args={[pal.ground, 60, 110]} />
      <hemisphereLight args={[p.dark ? '#9fb0d6' : '#ffffff', p.dark ? '#0d1220' : '#aab8e0', p.dark ? 0.8 : 1.2]} />
      <directionalLight position={[-14, 24, 12]} intensity={p.dark ? 0.95 : 1.15} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} shadow-bias={-0.0004} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[300, 300]} />
        <meshStandardMaterial color={pal.ground} />
      </mesh>

      <Road pal={pal} ticks={p.ticks} horizon={p.horizonDays} laneIn={p.laneIn} laneOut={p.laneOut} />
      <Flow reduced={p.reduced} />
      {TREES.map(([x, z]) => (
        <Tree key={`${x}${z}`} x={x} z={z} s={1.25} pal={pal} />
      ))}
      {BLOCKS.map(([x, z, w, h]) => (
        <B key={`${x}${z}`} p={[x, h / 2, z]} s={[w * 2, h, w * 1.4]} c={p.dark ? '#26304a' : '#cdd7ee'} />
      ))}

      <Vault pal={pal} status={p.status} selected={p.selected?.kind === 'district' && p.selected.id === 'treasury'} onSelect={() => p.onSelect({ kind: 'district', id: 'treasury' })} title={p.vaultTitle} value={p.vaultValue} />
      <Crates cover={p.cover} pal={pal} />
      <Forklift pal={pal} />
      {p.fog && <Fog pal={pal} label={p.fog.label} onReveal={p.fog.onReveal} reduced={p.reduced} />}

      {p.trucks.map((t) => (
        <Truck key={t.id} pal={pal} t={t} x={xs.get(t.id) ?? 0} selected={t.id === selId} onSelect={() => p.onSelect({ kind: 'item', id: t.id })} reduced={p.reduced} />
      ))}
    </Canvas>
  )
}
