import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls, OrthographicCamera } from '@react-three/drei'
import * as THREE from 'three'
import type { District, Risk } from '../engine'

/* ------------------------------------------------------------------ types */

import type { Provenance } from '../app/cashModel'
export type { Provenance }

export interface DistrictDatum {
  id: District
  /** this-week flow for flow districts, balance for reserves (EGP minor units) */
  amount: number
  flow: number
  dir: 'in' | 'out' | 'none'
  risk: Risk | undefined
  label: string
  value: string
}

export interface VanDatum {
  id: string
  district: Exclude<District, 'treasury'>
  dir: 'in' | 'out'
  prov: Provenance
  label: string
  status: string
  /** position of the due date inside the visible week, 0 = first day, 1 = last */
  due: number
}

export type Selection = { kind: 'district'; id: District } | { kind: 'item'; id: string } | null

export type CameraCmd = { n: number; type: 'zoom'; factor: number } | { n: number; type: 'rotate'; delta: number } | { n: number; type: 'home' } | { n: number; type: 'focus'; x: number; z: number } | { n: number; type: 'locate' } | null

export interface SceneProps {
  closing: number
  minCash: number
  scale: number
  districts: DistrictDatum[]
  vans: VanDatum[]
  selected: Selection
  onSelect: (s: Selection) => void
  ghost?: number
  dark: boolean
  reduced: boolean
  cmd: CameraCmd
  crateUnit: number
  treasuryLabel: string
  treasuryValue: string
  treasuryStatus: 'safe' | 'watch' | 'breach'
  /** districts covered by fog: cash that does not count in the current view */
  fogged?: Zone[]
  onFog?: (z: Zone) => void
  fogLabel?: string
}

/* ----------------------------------------------------------------- layout */

type Zone = Exclude<District, 'treasury'>
const R = 7 // ring road half-size around the treasury block

export const BLOCKS: Record<Zone | 'park', [number, number]> = {
  receivables: [-14, 0],
  pipeline: [-14, -14],
  reserves: [0, -14],
  fx: [14, -14],
  payables: [14, 0],
  tax: [14, 14],
  payroll: [0, 14],
  park: [-14, 14],
}
/** kept for the 2D fallback map */
export const DISTRICT_POS: Record<Zone, [number, number]> = Object.fromEntries(Object.entries(BLOCKS).filter(([k]) => k !== 'park')) as Record<Zone, [number, number]>

export function blockOf(d: District): [number, number] {
  return d === 'treasury' ? [0, 0] : BLOCKS[d]
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
type P = [number, number]

/** Perimeter parameter of a point lying on the ring road (clockwise from the north-west corner). */
function ringS([x, z]: P) {
  if (Math.abs(z + R) < 1e-6) return x + R
  if (Math.abs(x - R) < 1e-6) return 2 * R + (z + R)
  if (Math.abs(z - R) < 1e-6) return 4 * R + (R - x)
  return 6 * R + (R - z)
}
const CORNERS: { s: number; p: P }[] = [
  { s: 0, p: [-R, -R] },
  { s: 2 * R, p: [R, -R] },
  { s: 4 * R, p: [R, R] },
  { s: 6 * R, p: [-R, R] },
]
const PER = 8 * R

function ringPath(a: P, b: P): P[] {
  const sa = ringS(a)
  const sb = ringS(b)
  const cw = (sb - sa + PER) % PER
  const ccw = PER - cw
  const out: P[] = [a]
  if (cw <= ccw) {
    const cs = CORNERS.map((c) => ({ ...c, d: (c.s - sa + PER) % PER }))
      .filter((c) => c.d > 1e-6 && c.d < cw)
      .sort((x, y) => x.d - y.d)
    cs.forEach((c) => out.push(c.p))
  } else {
    const cs = CORNERS.map((c) => ({ ...c, d: (sa - c.s + PER) % PER }))
      .filter((c) => c.d > 1e-6 && c.d < ccw)
      .sort((x, y) => x.d - y.d)
    cs.forEach((c) => out.push(c.p))
  }
  out.push(b)
  return out
}

function routeFor(zone: Zone, dir: 'in' | 'out'): P[] {
  const [bx, bz] = BLOCKS[zone]
  const gate: P = [clamp(bx, -R, R), clamp(bz, -R, R)]
  const yard: P = [bx + (gate[0] - bx) * 0.5, bz + (gate[1] - bz) * 0.5]
  if (dir === 'in') {
    const ringEnd: P = [R, -1.6]
    return [yard, ...ringPath(gate, ringEnd), [4.4, -1.6]]
  }
  const ringStart: P = [-2.2, R]
  return [[-2.2, 4.4], ...ringPath(ringStart, gate), yard]
}

class Polyline {
  pts: THREE.Vector2[]
  cum: number[]
  length: number
  constructor(points: P[]) {
    this.pts = points.map((p) => new THREE.Vector2(p[0], p[1]))
    this.cum = [0]
    for (let i = 1; i < this.pts.length; i++) this.cum.push(this.cum[i - 1] + this.pts[i].distanceTo(this.pts[i - 1]))
    this.length = this.cum[this.cum.length - 1]
  }
  /** position + heading at distance d, offset to the right-hand lane */
  at(d: number, lane: number) {
    const dd = clamp(d, 0, this.length)
    let i = 1
    while (i < this.cum.length - 1 && this.cum[i] < dd) i++
    const a = this.pts[i - 1]
    const b = this.pts[i]
    const seg = this.cum[i] - this.cum[i - 1] || 1
    const t = (dd - this.cum[i - 1]) / seg
    const dir = b.clone().sub(a).normalize()
    const right = new THREE.Vector2(-dir.y, dir.x)
    const p = a.clone().lerp(b, t).addScaledVector(right, lane)
    return { x: p.x, z: p.y, heading: Math.atan2(dir.x, dir.y) }
  }
}

/* ---------------------------------------------------------------- palette */

function cssColor(name: string, fallback: string) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
  if (!ctx) return fallback
  ctx.fillStyle = fallback
  ctx.fillStyle = v
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`
}

export function usePalette(dark: boolean) {
  return useMemo(() => {
    const accent = cssColor('--t-accent', '#2f5bea')
    const accentStrong = cssColor('--t-accent-strong', '#1f45c8')
    const base = dark
      ? {
          ground: '#121824',
          plot: '#182031',
          curb: '#222c40',
          road: '#1c2434',
          lane: '#3b475e',
          wall: '#2a3449',
          wallSide: '#222b3e',
          glass: '#34507f',
          door: '#0b1120',
          crate: '#b98a55',
          crateTop: '#cfa06a',
          tree: '#2f9a6a',
          treeDark: '#277f58',
          trunk: '#6b5444',
          fence: '#2e3a52',
          park: '#173528',
          water: '#1d3c6e',
          parking: '#b8913a',
          white: '#d9e0ee',
        }
      : {
          ground: '#e7ecf7',
          plot: '#f4f6fb',
          curb: '#dce3f1',
          road: '#d6deee',
          lane: '#ffffff',
          wall: '#f7f8fc',
          wallSide: '#e6eaf4',
          glass: '#a9bdf3',
          door: '#25325f',
          crate: '#dcae74',
          crateTop: '#e8c08d',
          tree: '#6fd09b',
          treeDark: '#55bb85',
          trunk: '#8d6a51',
          fence: '#c4cde2',
          park: '#d7f0e2',
          water: '#b9cdf6',
          parking: '#f1c14f',
          white: '#ffffff',
        }
    return {
      ...base,
      accent,
      accentStrong,
      safe: cssColor('--t-safe', '#1f9d63'),
      watch: cssColor('--t-watch', '#d08a12'),
      breach: cssColor('--t-breach', '#d8433b'),
      info: cssColor('--t-info', '#3b82f6'),
    }
    // re-read CSS vars when theme flips
  }, [dark])
}
export type Pal = ReturnType<typeof usePalette>

/* ------------------------------------------------------------- primitives */

export function B({ p, s, c, opacity, emissive }: { p: [number, number, number]; s: [number, number, number]; c: string; opacity?: number; emissive?: number }) {
  return (
    <mesh position={p} castShadow={!opacity} receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={0.78} transparent={opacity !== undefined} opacity={opacity ?? 1} emissive={emissive ? c : '#000000'} emissiveIntensity={emissive ?? 0} depthWrite={opacity === undefined} />
    </mesh>
  )
}

export function Tree({ x, z, s = 1, pal }: { x: number; z: number; s?: number; pal: Pal }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 0.7, 6]} />
        <meshStandardMaterial color={pal.trunk} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow>
        <sphereGeometry args={[0.5, 14, 12]} />
        <meshStandardMaterial color={pal.tree} roughness={0.9} />
      </mesh>
      <mesh position={[0.1, 1.45, 0.05]} castShadow>
        <sphereGeometry args={[0.32, 12, 10]} />
        <meshStandardMaterial color={pal.treeDark} roughness={0.9} />
      </mesh>
    </group>
  )
}

/** Industrial building: pale walls, cobalt roof slab with a darker trim, dock doors on the +x / +z faces. */
function Building({ w, d, h, pal, doorsX = 0, doorsZ = 0, roofLogo }: { w: number; d: number; h: number; pal: Pal; doorsX?: number; doorsZ?: number; roofLogo?: boolean }) {
  const doors: ReactNode[] = []
  for (let i = 0; i < doorsX; i++) {
    const z = -d / 2 + ((i + 0.5) * d) / doorsX
    doors.push(
      <group key={`x${i}`} position={[w / 2 + 0.01, 0, z]}>
        <B p={[0, 0.62, 0]} s={[0.06, 1.24, 0.95]} c={pal.accentStrong} />
        <B p={[0.02, 0.58, 0]} s={[0.05, 1.1, 0.78]} c={pal.door} />
        <B p={[0.25, 0.22, 0]} s={[0.4, 0.4, 0.42]} c={pal.crate} />
      </group>,
    )
  }
  for (let i = 0; i < doorsZ; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / doorsZ
    doors.push(
      <group key={`z${i}`} position={[x, 0, d / 2 + 0.01]}>
        <B p={[0, 0.62, 0]} s={[0.95, 1.24, 0.06]} c={pal.accentStrong} />
        <B p={[0, 0.58, 0.02]} s={[0.78, 1.1, 0.05]} c={pal.door} />
      </group>,
    )
  }
  return (
    <group>
      <B p={[0, h / 2, 0]} s={[w, h, d]} c={pal.wall} />
      <B p={[0, h + 0.08, 0]} s={[w + 0.2, 0.16, d + 0.2]} c={pal.accent} />
      <B p={[w / 2 + 0.06, h - 0.12, 0]} s={[0.06, 0.18, d + 0.12]} c={pal.accentStrong} />
      <B p={[0, h - 0.12, d / 2 + 0.06]} s={[w + 0.12, 0.18, 0.06]} c={pal.accentStrong} />
      {roofLogo && (
        <mesh position={[0, h + 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[Math.min(w, d) * 0.16, 6]} />
          <meshStandardMaterial color={pal.white} />
        </mesh>
      )}
      {doors}
    </group>
  )
}

function Tower({ x, z, w, h, pal }: { x: number; z: number; w: number; h: number; pal: Pal }) {
  const bands = Math.max(2, Math.floor(h / 0.7))
  return (
    <group position={[x, 0, z]}>
      <B p={[0, h / 2, 0]} s={[w, h, w]} c={pal.wall} />
      {Array.from({ length: bands }, (_, i) => (
        <group key={i}>
          <B p={[w / 2 + 0.01, 0.45 + i * 0.7, 0]} s={[0.03, 0.32, w * 0.8]} c={pal.glass} />
          <B p={[0, 0.45 + i * 0.7, w / 2 + 0.01]} s={[w * 0.8, 0.32, 0.03]} c={pal.glass} />
        </group>
      ))}
      <B p={[0, h + 0.06, 0]} s={[w + 0.08, 0.12, w + 0.08]} c={pal.accent} />
    </group>
  )
}

/** Stack of cash crates. One crate ≈ `unit` of value; count is the evidence, not decoration. */
function Crates({ count, x, z, pal, tone, cols = 4 }: { count: number; x: number; z: number; pal: Pal; tone?: 'secure'; cols?: number }) {
  const n = Math.min(count, 48)
  const perLayer = cols * 2
  const items = Array.from({ length: n }, (_, i) => {
    const layer = Math.floor(i / perLayer)
    const k = i % perLayer
    return { x: (k % cols) * 0.5, z: Math.floor(k / cols) * 0.5, y: layer * 0.42 }
  })
  const c = tone === 'secure' ? pal.accent : pal.crate
  const top = tone === 'secure' ? pal.accentStrong : pal.crateTop
  return (
    <group position={[x, 0, z]}>
      <B p={[((cols - 1) * 0.5) / 2, 0.04, 0.25]} s={[cols * 0.5 + 0.1, 0.08, 1.1]} c={pal.accentStrong} />
      {items.map((it, i) => (
        <group key={i} position={[it.x, 0.08 + it.y, it.z]}>
          <B p={[0, 0.2, 0]} s={[0.44, 0.4, 0.44]} c={c} />
          <B p={[0, 0.405, 0]} s={[0.12, 0.01, 0.45]} c={top} />
        </group>
      ))}
    </group>
  )
}

function Pin({ color, y, reduced, pal }: { color: string; y: number; reduced: boolean; pal: Pal }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reduced) return
    ref.current.position.y = y + Math.sin(clock.elapsedTime * 2.2) * 0.12
  })
  return (
    <group ref={ref} position={[0, y, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <sphereGeometry args={[0.42, 20, 16]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.08, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.32, 0.62, 16]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.58, 0.33]}>
        <sphereGeometry args={[0.15, 12, 10]} />
        <meshStandardMaterial color={pal.white} />
      </mesh>
      <mesh position={[0, -y + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 20]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} />
      </mesh>
    </group>
  )
}

/** Corner brackets around a box: the selection affordance from the reference. */
export function Brackets({ w, h, d, color }: { w: number; h: number; d: number; color: string }) {
  const geom = useMemo(() => {
    const pts: number[] = []
    const L = 0.28
    for (const sx of [-1, 1])
      for (const sy of [0, 1])
        for (const sz of [-1, 1]) {
          const x = (sx * w) / 2
          const y = sy * h
          const z = (sz * d) / 2
          pts.push(x, y, z, x - sx * w * L, y, z)
          pts.push(x, y, z, x, y + (sy ? -1 : 1) * h * L, z)
          pts.push(x, y, z, x, y, z - sz * d * L)
        }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [w, h, d])
  return (
    <lineSegments geometry={geom}>
      <lineBasicMaterial color={color} />
    </lineSegments>
  )
}

/* -------------------------------------------------------------- districts */

function DistrictModel({ id, pal, crates }: { id: Zone | 'park'; pal: Pal; crates: number }) {
  switch (id) {
    case 'receivables':
      return (
        <group>
          <Tower x={-3} z={-2.6} w={2.2} h={4.6} pal={pal} />
          <Tower x={-3.2} z={1.2} w={2} h={3.2} pal={pal} />
          <Tower x={0.2} z={-3.4} w={1.8} h={2.6} pal={pal} />
          <Crates count={crates} x={1.4} z={0.6} pal={pal} />
          <Tree x={-0.6} z={3.8} pal={pal} />
          <Tree x={-4.4} z={4} s={0.8} pal={pal} />
        </group>
      )
    case 'pipeline':
      // Unsigned deals: translucent shells under construction (uncertain by construction)
      return (
        <group>
          <B p={[-1.5, 1.4, -1.2]} s={[3.6, 2.8, 3]} c={pal.accent} opacity={0.14} />
          <group position={[-1.5, 0, -1.2]}>
            <Brackets w={3.6} h={2.8} d={3} color={pal.accent} />
          </group>
          <B p={[-1.5, 0.08, -1.2]} s={[3.8, 0.16, 3.2]} c={pal.curb} />
          <B p={[2.4, 2.6, -2.4]} s={[0.2, 5.2, 0.2]} c={pal.parking} />
          <B p={[1.2, 5.15, -2.4]} s={[3.2, 0.16, 0.16]} c={pal.parking} />
          <B p={[0.2, 4.4, -2.4]} s={[0.04, 1.4, 0.04]} c={pal.fence} />
          <Crates count={crates} x={0.8} z={1.6} pal={pal} cols={3} />
          <Tree x={-4} z={3.6} s={0.8} pal={pal} />
        </group>
      )
    case 'reserves':
      return (
        <group>
          <Building w={5} d={3.4} h={1.8} pal={pal} doorsZ={2} />
          {[-1.8, -0.6, 0.6, 1.8].map((x) => (
            <B key={x} p={[x, 0.9, 1.95]} s={[0.22, 1.8, 0.22]} c={pal.wallSide} />
          ))}
          <Crates count={crates} x={-1.8} z={3.2} pal={pal} tone="secure" cols={6} />
          <Tree x={-4.2} z={-3.4} pal={pal} />
          <Tree x={4} z={-3.6} s={0.9} pal={pal} />
        </group>
      )
    case 'fx':
      return (
        <group>
          {[
            [-3, 0, -3, pal.accent],
            [-3, 1, -3, pal.watch],
            [-3, 0, -1.6, pal.info],
            [0.2, 0, -3, pal.safe],
            [0.2, 1, -3, pal.accent],
            [0.2, 0, -1.6, pal.accentStrong],
          ].map(([x, y, z, c], i) => (
            <group key={i}>
              <B p={[(x as number) + 1.2, 0.5 + (y as number), z as number]} s={[2.8, 0.95, 1.2]} c={c as string} />
            </group>
          ))}
          <B p={[3.6, 2.4, -2]} s={[0.25, 4.8, 0.25]} c={pal.accentStrong} />
          <B p={[2.2, 4.7, -2]} s={[3.2, 0.22, 0.3]} c={pal.accentStrong} />
          <Crates count={crates} x={-2} z={1.6} pal={pal} />
          <Tree x={3.6} z={3.6} pal={pal} />
        </group>
      )
    case 'payables':
      return (
        <group>
          <group position={[-0.8, 0, -1]}>
            <Building w={5.6} d={4.2} h={2.2} pal={pal} doorsZ={3} roofLogo />
          </group>
          <Crates count={crates} x={-2.6} z={2.4} pal={pal} cols={5} />
          <Tree x={3.8} z={3.8} pal={pal} />
          <Tree x={3.4} z={-4} s={0.8} pal={pal} />
        </group>
      )
    case 'tax':
      return (
        <group>
          <B p={[-0.6, 0.15, -0.6]} s={[5.6, 0.3, 4.6]} c={pal.curb} />
          <B p={[-0.6, 1.25, -1]} s={[4.6, 1.9, 3.2]} c={pal.wall} />
          <B p={[-0.6, 2.32, -1]} s={[4.9, 0.24, 3.5]} c={pal.accent} />
          {[-2.4, -1.5, -0.6, 0.3, 1.2].map((x) => (
            <B key={x} p={[x, 1.2, 0.85]} s={[0.24, 1.8, 0.24]} c={pal.white} />
          ))}
          <B p={[2.6, 1.6, 1.6]} s={[0.06, 3.2, 0.06]} c={pal.fence} />
          <B p={[2.95, 2.95, 1.6]} s={[0.7, 0.42, 0.03]} c={pal.accent} />
          <Crates count={crates} x={-2.6} z={2.6} pal={pal} />
          <Tree x={3.8} z={-3.8} pal={pal} />
        </group>
      )
    case 'payroll':
      return (
        <group>
          <group position={[-0.8, 0, -1]}>
            <Building w={5.2} d={3.6} h={2.6} pal={pal} doorsX={2} roofLogo />
          </group>
          {/* 28 staff, one figure per four people */}
          {Array.from({ length: 7 }, (_, i) => (
            <group key={i} position={[2.6 + (i % 2) * 0.7, 0, -2.2 + Math.floor(i / 2) * 0.9]}>
              <mesh position={[0, 0.3, 0]} castShadow>
                <capsuleGeometry args={[0.14, 0.32, 4, 10]} />
                <meshStandardMaterial color={i % 3 === 0 ? pal.accent : pal.accentStrong} />
              </mesh>
              <mesh position={[0, 0.72, 0]} castShadow>
                <sphereGeometry args={[0.13, 10, 10]} />
                <meshStandardMaterial color={pal.crateTop} />
              </mesh>
            </group>
          ))}
          <Crates count={crates} x={-2.8} z={2.2} pal={pal} cols={5} />
          <Tree x={-4.2} z={-4} pal={pal} />
        </group>
      )
    case 'park':
      return (
        <group>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]} receiveShadow>
            <planeGeometry args={[11, 11]} />
            <meshStandardMaterial color={pal.park} />
          </mesh>
          {[
            [-3, -3],
            [-1, -4],
            [2, -3.4],
            [3.6, -1],
            [-3.8, 0.4],
            [0.4, -0.6],
            [2.6, 2],
            [-2, 2.6],
            [0.6, 3.6],
            [4, 4],
          ].map(([x, z], i) => (
            <Tree key={i} x={x} z={z} s={0.8 + ((i * 37) % 5) / 10} pal={pal} />
          ))}
        </group>
      )
  }
}

/* --------------------------------------------------------------- treasury */

function Treasury({ closing, minCash, scale, pal, ghost, status }: { closing: number; minCash: number; scale: number; pal: Pal; ghost?: number; status: 'safe' | 'watch' | 'breach' }) {
  const liquid = useRef<THREE.Mesh>(null)
  const H = 5
  const level = (v: number) => 0.15 + H * clamp(v / scale, 0, 1)
  const target = level(closing)
  const minH = level(minCash)
  const tone = status === 'breach' ? pal.breach : status === 'watch' ? pal.watch : pal.accent
  useFrame((_, dt) => {
    const m = liquid.current
    if (!m) return
    const h = THREE.MathUtils.damp(m.scale.y, target, 5, dt)
    m.scale.y = h
    m.position.y = 0.2 + h / 2
  })
  return (
    <group>
      <group position={[-0.6, 0, -0.6]}>
        <Building w={6.4} d={5.4} h={2.8} pal={pal} doorsX={2} doorsZ={2} roofLogo />
      </group>
      {/* parking stripes at the in-dock */}
      {[-2.6, -0.6].map((z) => (
        <B key={z} p={[4.4, 0.03, z]} s={[1.6, 0.02, 0.06]} c={pal.parking} />
      ))}
      {/* the cash tank: liquid height = closing cash, red ring = minimum buffer */}
      <group position={[4.3, 0, 4.3]}>
        <mesh position={[0, 0.1, 0]} receiveShadow>
          <cylinderGeometry args={[1.25, 1.35, 0.2, 32]} />
          <meshStandardMaterial color={pal.accentStrong} />
        </mesh>
        <mesh ref={liquid} position={[0, 0.7, 0]} scale={[1, target, 1]}>
          <cylinderGeometry args={[0.95, 0.95, 1, 32]} />
          <meshStandardMaterial color={tone} roughness={0.3} emissive={tone} emissiveIntensity={0.15} />
        </mesh>
        <mesh position={[0, 0.2 + H / 2 + 0.08, 0]}>
          <cylinderGeometry args={[1.08, 1.08, H + 0.15, 32, 1, true]} />
          <meshStandardMaterial color={pal.glass} transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.2 + minH, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.12, 0.05, 8, 40]} />
          <meshStandardMaterial color={pal.breach} emissive={pal.breach} emissiveIntensity={0.4} />
        </mesh>
        {ghost !== undefined && (
          <mesh position={[0, 0.2 + level(ghost), 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.14, 0.04, 8, 40]} />
            <meshStandardMaterial color={pal.info} emissive={pal.info} emissiveIntensity={0.5} />
          </mesh>
        )}
        <mesh position={[0, 0.3 + H + 0.1, 0]}>
          <cylinderGeometry args={[1.12, 1.12, 0.12, 32]} />
          <meshStandardMaterial color={pal.accent} />
        </mesh>
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ roads */

function Roads({ pal }: { pal: Pal }) {
  const EXT = 23
  const lines: { x: number; z: number; w: number; d: number }[] = []
  for (const v of [-R, R]) {
    lines.push({ x: v, z: 0, w: 1.9, d: EXT * 2 })
    lines.push({ x: 0, z: v, w: EXT * 2, d: 1.9 })
  }
  const dashes = useMemo(() => {
    const out: { x: number; z: number; rot: boolean }[] = []
    for (const v of [-R, R])
      for (let t = -EXT + 1; t < EXT; t += 1.4) {
        if (Math.abs(Math.abs(t) - R) < 1.2) continue
        out.push({ x: v, z: t, rot: false })
        out.push({ x: t, z: v, rot: true })
      }
    return out
  }, [])
  return (
    <group>
      {lines.map((l, i) => (
        <mesh key={i} position={[l.x, 0.02, l.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[l.w, l.d]} />
          <meshStandardMaterial color={pal.road} />
        </mesh>
      ))}
      {dashes.map((d, i) => (
        <mesh key={i} position={[d.x, 0.03, d.z]} rotation={[-Math.PI / 2, 0, d.rot ? Math.PI / 2 : 0]}>
          <planeGeometry args={[0.08, 0.6]} />
          <meshBasicMaterial color={pal.lane} />
        </mesh>
      ))}
    </group>
  )
}

function Plot({ x, z, pal, selected, tone }: { x: number; z: number; pal: Pal; selected?: boolean; tone?: string }) {
  return (
    <group position={[x, 0, z]}>
      <B p={[0, 0.03, 0]} s={[11.6, 0.06, 11.6]} c={pal.curb} />
      <mesh position={[0, 0.065, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[11.2, 11.2]} />
        <meshStandardMaterial color={pal.plot} />
      </mesh>
      {tone && (
        <mesh key={tone} position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[11.2, 11.2]} />
          <meshBasicMaterial color={tone} transparent opacity={0.13} depthWrite={false} />
        </mesh>
      )}
      {selected && (
        <group position={[0, 0.07, 0]}>
          <Brackets w={11.4} h={0.01} d={11.4} color={pal.accent} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <planeGeometry args={[11.2, 11.2]} />
            <meshBasicMaterial color={pal.accent} transparent opacity={0.07} depthWrite={false} />
          </mesh>
        </group>
      )}
    </group>
  )
}

function Fence({ from, to, pal }: { from: P; to: P; pal: Pal }) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1])
  const ang = Math.atan2(to[0] - from[0], to[1] - from[1])
  const posts = Math.floor(len / 1.2)
  return (
    <group position={[from[0], 0, from[1]]} rotation={[0, ang, 0]}>
      <B p={[0, 0.5, len / 2]} s={[0.03, 0.04, len]} c={pal.fence} />
      <mesh position={[0, 0.28, len / 2]}>
        <boxGeometry args={[0.02, 0.5, len]} />
        <meshStandardMaterial color={pal.fence} transparent opacity={0.35} />
      </mesh>
      {Array.from({ length: posts + 1 }, (_, i) => (
        <B key={i} p={[0, 0.28, i * 1.2]} s={[0.06, 0.56, 0.06]} c={pal.fence} />
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------- vans */

function VanBody({ pal, prov, dir }: { pal: Pal; prov: Provenance; dir: 'in' | 'out' }) {
  const stripe = prov === 'uncertain' ? pal.watch : dir === 'in' ? pal.safe : pal.accent
  const ghost = prov === 'uncertain'
  return (
    <group>
      <B p={[0, 0.5, -0.22]} s={[0.72, 0.74, 1.3]} c={pal.white} opacity={ghost ? 0.55 : undefined} />
      <B p={[0.365, 0.52, -0.22]} s={[0.01, 0.16, 1.2]} c={stripe} />
      <B p={[-0.365, 0.52, -0.22]} s={[0.01, 0.16, 1.2]} c={stripe} />
      <B p={[0, 0.4, 0.66]} s={[0.68, 0.56, 0.42]} c={dir === 'in' ? pal.accent : pal.accentStrong} opacity={ghost ? 0.6 : undefined} />
      <B p={[0, 0.52, 0.875]} s={[0.56, 0.2, 0.02]} c={pal.door} />
      {[-0.5, 0.15, 0.62].map((z) => (
        <group key={z}>
          <mesh position={[0.3, 0.13, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.12, 12]} />
            <meshStandardMaterial color={pal.door} />
          </mesh>
          <mesh position={[-0.3, 0.13, z]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.12, 12]} />
            <meshStandardMaterial color={pal.door} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Vans({ vans, pal, reduced, selectedId, onSelect, onFollow }: { vans: VanDatum[]; pal: Pal; reduced: boolean; selectedId: string | null; onSelect: (id: string) => void; onFollow: (x: number, z: number) => void }) {
  const routes = useMemo(() => {
    const m = new Map<string, Polyline>()
    vans.forEach((v) => {
      const key = `${v.district}-${v.dir}`
      if (!m.has(key)) m.set(key, new Polyline(routeFor(v.district, v.dir)))
    })
    return m
  }, [vans])
  const groups = useMemo(() => {
    const byRoute = new Map<string, VanDatum[]>()
    vans.forEach((v) => {
      const k = `${v.district}-${v.dir}`
      byRoute.set(k, [...(byRoute.get(k) ?? []), v])
    })
    return byRoute
  }, [vans])
  const refs = useRef<Record<string, THREE.Group | null>>({})
  const SPEED = 2.4
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    groups.forEach((list, key) => {
      const route = routes.get(key)!
      list.forEach((v, i) => {
        const g = refs.current[v.id]
        if (!g) return
        const loop = route.length + 3
        // spacing follows the due date: early-week items lead the convoy
        const phase = reduced ? (0.15 + 0.75 * v.due) * route.length : (t * SPEED + (1 - v.due) * loop * 0.8 + (i % 2) * 0.6) % loop
        const d = Math.min(phase, route.length)
        const p = route.at(d, 0.42)
        g.position.set(p.x, 0.04, p.z)
        g.rotation.y = p.heading
        // fade in at the start, park briefly at the end
        const s = phase > route.length ? Math.max(0, 1 - (phase - route.length) / 3) : Math.min(1, phase / 0.8)
        g.scale.setScalar(reduced ? 1 : Math.max(0.001, Math.min(1, s * 1.2)))
        if (v.id === selectedId) onFollow(p.x, p.z)
      })
    })
  })
  return (
    <group>
      {vans.map((v) => {
        const sel = v.id === selectedId
        return (
          <group
            key={v.id}
            ref={(g) => {
              refs.current[v.id] = g
            }}
            onClick={(e) => {
              e.stopPropagation()
              onSelect(v.id)
            }}
            onPointerOver={(e) => {
              e.stopPropagation()
              document.body.style.cursor = 'pointer'
            }}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <VanBody pal={pal} prov={v.prov} dir={v.dir} />
            {sel && (
              <>
                <group position={[0, 0, 0.1]}>
                  <Brackets w={1.25} h={1.1} d={2.1} color={pal.accent} />
                </group>
                <Html position={[0, 1.7, 0]} center zIndexRange={[40, 0]}>
                  <div className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-2 py-1 text-2xs font-semibold text-on-accent shadow-pop">
                    {v.label}
                    <span className="rounded bg-on-accent/20 px-1 font-medium">{v.status}</span>
                  </div>
                </Html>
              </>
            )}
          </group>
        )
      })}
    </group>
  )
}

/* -------------------------------------------------------------------- fog */

const PUFFS: [number, number, number][] = [
  [0, 0, 3.4],
  [-3, -2.4, 2.4],
  [2.8, -2.6, 2.6],
  [-2.6, 2.8, 2.5],
  [3, 2.6, 2.3],
  [0, -4, 1.9],
  [0, 4.2, 1.8],
  [-4.2, 0, 1.9],
  [4.2, 0, 1.9],
]

/** Soft cloud bank over a district whose cash is excluded from the current view. Click to reveal. */
function FogBank({ x, z, pal, reduced, label, onReveal }: { x: number; z: number; pal: Pal; reduced: boolean; label?: string; onReveal?: () => void }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reduced) return
    ref.current.children.forEach((c, i) => {
      if (c.type === 'Mesh') c.position.y = 1.4 + Math.sin(clock.elapsedTime * 0.6 + i) * 0.18
    })
  })
  return (
    <group position={[x, 0, z]}>
      <group
        ref={ref}
        onClick={(e) => {
          e.stopPropagation()
          onReveal?.()
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        {PUFFS.map(([px, pz, r], i) => (
          <mesh key={i} position={[px, 1.4, pz]} scale={[1, 0.62, 1]}>
            <sphereGeometry args={[r, 20, 14]} />
            <meshStandardMaterial color={pal.white} transparent opacity={0.82} roughness={1} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {label && (
        <Html position={[0, 3.6, 0]} center zIndexRange={[30, 0]}>
          <button type="button" onClick={onReveal} className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-line bg-surface/95 px-2 py-1 text-2xs font-semibold text-ink-2 shadow-card hover:border-line-strong">
            <span className="size-1.5 rounded-full border border-dashed border-ink-3" />
            {label}
          </button>
        </Html>
      )}
    </group>
  )
}

/* ----------------------------------------------------------------- camera */

const POLAR = 0.96
const homeZoomFor = (w: number, h: number) => Math.max(12, Math.min(w / 70, h / 38))
const HOME_AZ = Math.PI / 4
const HOME_TARGET = new THREE.Vector3(2.5, 0, 2.5)

export function CameraRig({
  cmd,
  follow,
  following,
  home = HOME_TARGET,
  homeAz = HOME_AZ,
  zoomFor = homeZoomFor,
}: {
  cmd: CameraCmd
  follow: React.MutableRefObject<{ x: number; z: number } | null>
  following: React.MutableRefObject<boolean>
  home?: THREE.Vector3
  homeAz?: number
  zoomFor?: (w: number, h: number) => number
}) {
  const { camera, size, controls } = useThree() as unknown as {
    camera: THREE.OrthographicCamera
    size: { width: number; height: number }
    controls: { target: THREE.Vector3; getAzimuthalAngle(): number; setAzimuthalAngle(a: number): void; update(): void } | null
  }
  const anim = useRef<{ zoom?: number; az?: number; target?: THREE.Vector3 } | null>(null)
  const homeZoom = zoomFor(size.width, size.height)
  useEffect(() => {
    if (!cmd || !controls) return
    if (cmd.type === 'zoom') anim.current = { zoom: clamp(camera.zoom * cmd.factor, 10, 90) }
    if (cmd.type === 'rotate') anim.current = { az: controls.getAzimuthalAngle() + cmd.delta }
    if (cmd.type === 'home') anim.current = { zoom: homeZoom, az: homeAz, target: home.clone() }
    if (cmd.type === 'locate') {
      following.current = true
      anim.current = { zoom: Math.max(camera.zoom, homeZoom * 1.5) }
    }
    if (cmd.type === 'home') following.current = false
    if (cmd.type === 'focus') anim.current = { target: new THREE.Vector3(cmd.x, 0, cmd.z), zoom: Math.max(camera.zoom, homeZoom * 1.35) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd?.n])
  useFrame((_, dt) => {
    if (!controls) return
    const a = anim.current
    if (following.current && follow.current) {
      controls.target.lerp(new THREE.Vector3(follow.current.x, 0, follow.current.z), Math.min(1, dt * 3))
      controls.update()
    }
    if (!a) return
    let done = true
    if (a.zoom !== undefined) {
      camera.zoom = THREE.MathUtils.damp(camera.zoom, a.zoom, 6, dt)
      camera.updateProjectionMatrix()
      if (Math.abs(camera.zoom - a.zoom) > 0.05) done = false
    }
    if (a.az !== undefined) {
      const cur = controls.getAzimuthalAngle()
      let diff = a.az - cur
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      controls.setAzimuthalAngle(cur + diff * Math.min(1, dt * 6))
      if (Math.abs(diff) > 0.003) done = false
    }
    if (a.target) {
      controls.target.lerp(a.target, Math.min(1, dt * 5))
      if (controls.target.distanceTo(a.target) > 0.02) done = false
    }
    controls.update()
    if (done) anim.current = null
  })
  return null
}

/* ------------------------------------------------------------------ scene */

export default function CashWorldScene(p: SceneProps) {
  const pal = usePalette(p.dark)
  const follow = useRef<{ x: number; z: number } | null>(null)
  const following = useRef(false)
  const selectedVan = p.selected?.kind === 'item' ? p.selected.id : null
  const selectedDistrict = p.selected?.kind === 'district' ? p.selected.id : null
  useEffect(() => {
    follow.current = null
    following.current = false
  }, [selectedVan])
  const select = (s: Selection) => p.onSelect(s)
  const hover = {
    onPointerOver: (e: { stopPropagation(): void }) => {
      e.stopPropagation()
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => (document.body.style.cursor = ''),
  }
  const camR = 40
  const camPos: [number, number, number] = [HOME_TARGET.x + camR * Math.sin(POLAR) * Math.sin(HOME_AZ), camR * Math.cos(POLAR), HOME_TARGET.z + camR * Math.sin(POLAR) * Math.cos(HOME_AZ)]

  return (
    <Canvas shadows flat dpr={[1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={() => select(null)}>
      <OrthographicCamera makeDefault position={camPos} zoom={homeZoomFor(window.innerWidth, window.innerHeight - 64)} near={-200} far={400} />
      <OrbitControls
        makeDefault
        target={HOME_TARGET}
        enableDamping
        dampingFactor={0.12}
        minPolarAngle={POLAR - 0.12}
        maxPolarAngle={POLAR + 0.06}
        minZoom={10}
        maxZoom={90}
        screenSpacePanning={false}
        mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
        onStart={() => (following.current = false)}
      />
      <CameraRig cmd={p.cmd} follow={follow} following={following} />
      <hemisphereLight args={[p.dark ? '#9fb0d6' : '#ffffff', p.dark ? '#0d1220' : '#c9d4ee', p.dark ? 0.75 : 1.15]} />
      <directionalLight position={[18, 30, 10]} intensity={p.dark ? 1 : 1.25} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={26} shadow-camera-bottom={-26} shadow-bias={-0.0004} />

      {/* ground + river Nile along the west edge */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <planeGeometry args={[140, 140]} />
        <meshStandardMaterial color={pal.ground} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-26, 0.005, 0]}>
        <planeGeometry args={[4.5, 140]} />
        <meshStandardMaterial color={pal.water} roughness={0.25} />
      </mesh>
      <Roads pal={pal} />
      <Fence from={[-20.2, -8.4]} to={[-20.2, 8.4]} pal={pal} />
      <Fence from={[8.4, 20.2]} to={[19.6, 20.2]} pal={pal} />
      <Fence from={[20.2, -19.6]} to={[20.2, 19.6]} pal={pal} />
      {[-19.5, -12, 12, 19.5].flatMap((v, i) => [<Tree key={`ta${i}`} x={v} z={-21.6} s={0.8} pal={pal} />, <Tree key={`tb${i}`} x={21.6} z={v} s={0.8} pal={pal} />])}

      {/* treasury */}
      <group
        onClick={(e) => {
          e.stopPropagation()
          select({ kind: 'district', id: 'treasury' })
        }}
        {...hover}
      >
        <Plot x={0} z={0} pal={pal} selected={selectedDistrict === 'treasury'} tone={p.treasuryStatus === 'breach' ? pal.breach : undefined} />
        <Treasury closing={p.closing} minCash={p.minCash} scale={p.scale} pal={pal} ghost={p.ghost} status={p.treasuryStatus} />
        {p.treasuryStatus !== 'safe' && (
          <group position={[4.3, 0, 4.3]}>
            <Pin color={p.treasuryStatus === 'breach' ? pal.breach : pal.watch} y={6.2} reduced={p.reduced} pal={pal} />
          </group>
        )}
      </group>

      {/* districts */}
      {(Object.keys(BLOCKS) as (Zone | 'park')[]).map((id) => {
        const [x, z] = BLOCKS[id]
        if (id === 'park')
          return (
            <group key={id} position={[x, 0, z]}>
              <Plot x={0} z={0} pal={pal} />
              <DistrictModel id="park" pal={pal} crates={0} />
            </group>
          )
        const d = p.districts.find((dd) => dd.id === id)
        if (!d) return null
        const sel = selectedDistrict === id
        const riskTone = d.risk ? (d.risk.severity === 'breach' ? pal.breach : pal.watch) : undefined
        const crates = Math.round(d.amount / p.crateUnit)
        return (
          <group
            key={id}
            position={[x, 0, z]}
            onClick={(e) => {
              e.stopPropagation()
              select({ kind: 'district', id })
            }}
            {...hover}
          >
            <Plot x={0} z={0} pal={pal} selected={sel} tone={riskTone} />
            <DistrictModel id={id} pal={pal} crates={crates} />
            {(riskTone || d.flow > 0) && (
              <group position={[1.5, 0, 0.5]}>
                <Pin color={riskTone ?? pal.accent} y={id === 'receivables' ? 5.4 : 3.6} reduced={p.reduced} pal={pal} />
              </group>
            )}
            <Html position={[0, 0.2, 3.4]} center zIndexRange={[20, 0]}>
              <button
                type="button"
                onClick={() => select({ kind: 'district', id })}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-start shadow-card transition-colors ${sel ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface/95 text-ink hover:border-line-strong'}`}
              >
                <span className={`size-2 rounded-full ${d.risk ? (d.risk.severity === 'breach' ? 'bg-breach' : 'bg-watch') : d.dir === 'in' ? 'bg-safe' : d.dir === 'out' ? 'bg-accent' : 'bg-ink-3'}`} />
                <span className="text-2xs font-semibold">{d.label}</span>
                <span className={`text-2xs tnum ${sel ? '' : 'text-ink-3'}`}>{d.value}</span>
              </button>
            </Html>
          </group>
        )
      })}

      <Html position={[-0.6, 0.2, 2.6]} center zIndexRange={[20, 0]}>
        <button
          type="button"
          onClick={() => select({ kind: 'district', id: 'treasury' })}
          className={`flex items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-start shadow-card transition-colors ${selectedDistrict === 'treasury' ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface/95 text-ink hover:border-line-strong'}`}
        >
          <span className={`size-2 rounded-full ${p.treasuryStatus === 'breach' ? 'bg-breach' : p.treasuryStatus === 'watch' ? 'bg-watch' : 'bg-safe'}`} />
          <span className="text-2xs font-semibold">{p.treasuryLabel}</span>
          <span className={`text-2xs tnum ${selectedDistrict === 'treasury' ? '' : 'text-ink-3'}`}>{p.treasuryValue}</span>
        </button>
      </Html>
      {(p.fogged ?? []).map((z) => (
        <FogBank key={z} x={BLOCKS[z][0]} z={BLOCKS[z][1]} pal={pal} reduced={p.reduced} label={p.fogLabel} onReveal={() => p.onFog?.(z)} />
      ))}
      <Vans
        vans={p.vans}
        pal={pal}
        reduced={p.reduced}
        selectedId={selectedVan}
        onSelect={(id) => select({ kind: 'item', id })}
        onFollow={(x, z) => {
          follow.current = { x, z }
        }}
      />
    </Canvas>
  )
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

export function useReducedMotionPref() {
  const [r, setR] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const h = () => setR(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return r
}
