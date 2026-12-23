'use client';

import React, { useRef, useState, useMemo, Suspense, useSyncExternalStore } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sphere, OrbitControls, Html, Line, Stars } from '@react-three/drei';
import * as THREE from 'three';

/* ── Destination data ──────────────────────────────────────── */
interface Destination {
  name: string;
  country: string;
  lat: number;
  lng: number;
  color: string;
  tagline: string;
}

const DESTINATIONS: Destination[] = [
  { name: 'Paris',     country: 'France',      lat: 48.86,  lng: 2.35,    color: '#D8C8AA', tagline: 'Art, cafés, and long evenings.' },
  { name: 'Tokyo',     country: 'Japan',       lat: 35.69,  lng: 139.69,  color: '#D8C8AA', tagline: 'Temples, neon, and perfect ramen.' },
  { name: 'Rome',      country: 'Italy',       lat: 41.90,  lng: 12.50,   color: '#D8C8AA', tagline: 'History in every cobblestone.' },
  { name: 'Bali',      country: 'Indonesia',   lat: -8.34,  lng: 115.09,  color: '#D8C8AA', tagline: 'Rice terraces and ocean sunsets.' },
  { name: 'New York',  country: 'USA',         lat: 40.71,  lng: -74.01,  color: '#D8C8AA', tagline: 'The city that never quite sleeps.' },
  { name: 'Barcelona', country: 'Spain',       lat: 41.39,  lng: 2.16,    color: '#D8C8AA', tagline: 'Gaudí, tapas, and golden beaches.' },
  { name: 'Cape Town', country: 'South Africa',lat: -33.93, lng: 18.42,   color: '#D8C8AA', tagline: 'Mountains meeting the Atlantic.' },
  { name: 'Kyoto',     country: 'Japan',       lat: 35.01,  lng: 135.77,  color: '#D8C8AA', tagline: 'Cherry blossoms and old Japan.' },
];

/* ── Coordinate math ───────────────────────────────────────── */
function latLngToVec3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi   = (90 - lat)  * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
     radius * Math.cos(phi),
     radius * Math.sin(phi) * Math.sin(theta)
  );
}

function arcPoints(a: THREE.Vector3, b: THREE.Vector3, segments = 48, height = 0.35): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const mid = new THREE.Vector3().lerpVectors(a, b, t);
    const len = mid.length();
    mid.normalize().multiplyScalar(len + height * Math.sin(Math.PI * t));
    points.push(mid);
  }
  return points;
}

/* ── City Marker ────────────────────────────────────────────── */
function CityMarker({ dest, onHover, onLeave, onClick, isHovered }: {
  dest: Destination;
  onHover: (d: Destination) => void;
  onLeave: () => void;
  onClick: (d: Destination) => void;
  isHovered: boolean;
}) {
  const pos = latLngToVec3(dest.lat, dest.lng, 1.01);
  const dotRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((_, delta) => {
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.8;
      const s = isHovered ? 1 + 0.3 * Math.sin(Date.now() * 0.004) : 1;
      ringRef.current.scale.setScalar(s);
    }
    if (dotRef.current) {
      const s = isHovered ? 1.8 : 1;
      dotRef.current.scale.lerp(new THREE.Vector3(s, s, s), 0.1);
    }
  });

  return (
    <group position={pos} lookAt={new THREE.Vector3(0, 0, 0)}>
      {/* Dot */}
      <mesh
        ref={dotRef}
        onPointerEnter={() => onHover(dest)}
        onPointerLeave={onLeave}
        onClick={() => onClick(dest)}
      >
        <sphereGeometry args={[0.018, 12, 12]} />
        <meshStandardMaterial
          color={isHovered ? '#B86B4B' : '#D8C8AA'}
          emissive={isHovered ? '#B86B4B' : '#8A7060'}
          emissiveIntensity={isHovered ? 1.5 : 0.6}
        />
      </mesh>

      {/* Hover ring */}
      {isHovered && (
        <mesh ref={ringRef}>
          <ringGeometry args={[0.028, 0.038, 24]} />
          <meshBasicMaterial color="#B86B4B" transparent opacity={0.7} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Label */}
      {isHovered && (
        <Html distanceFactor={4} center style={{ pointerEvents: 'none' }}>
          <div
            className="px-3 py-2 rounded-xl text-center shadow-xl"
            style={{
              background: 'rgba(16,38,31,0.95)',
              border: '1px solid rgba(216,200,170,0.3)',
              backdropFilter: 'blur(8px)',
              minWidth: '120px',
              transform: 'translateY(-48px)',
            }}
          >
            <p className="font-display text-sm font-bold" style={{ color: '#F5F1E8' }}>{dest.name}</p>
            <p className="text-xs mt-0.5" style={{ color: '#D8C8AA' }}>{dest.country}</p>
          </div>
        </Html>
      )}
    </group>
  );
}

/* ── Route Arc ──────────────────────────────────────────────── */
function RouteArc({ from, to, progress }: { from: Destination; to: Destination; progress: number }) {
  const a = latLngToVec3(from.lat, from.lng, 1.01);
  const b = latLngToVec3(to.lat, to.lng, 1.01);
  const pts = useMemo(() => arcPoints(a, b), [from, to]);
  const visible = pts.slice(0, Math.floor(pts.length * Math.min(1, progress)));

  if (visible.length < 2) return null;
  return (
    <Line
      points={visible}
      color="#B86B4B"
      lineWidth={1.5}
      transparent
      opacity={0.8}
    />
  );
}

/* ── Earth Sphere ───────────────────────────────────────────── */
function Earth({ onHoverDest, onLeaveDest, onClickDest, hoveredDest }: {
  onHoverDest: (d: Destination) => void;
  onLeaveDest: () => void;
  onClickDest: (d: Destination) => void;
  hoveredDest: Destination | null;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.06;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Ocean */}
      <Sphere args={[1, 64, 64]}>
        <meshPhongMaterial color="#1C3D2E" shininess={20} specular="#2A5040" />
      </Sphere>

      {/* Atmosphere glow */}
      <Sphere args={[1.06, 32, 32]}>
        <meshBasicMaterial color="#10261F" transparent opacity={0.18} side={THREE.BackSide} />
      </Sphere>

      {/* Outer glow */}
      <Sphere args={[1.12, 32, 32]}>
        <meshBasicMaterial color="#D8C8AA" transparent opacity={0.04} side={THREE.BackSide} />
      </Sphere>

      {/* City markers */}
      {DESTINATIONS.map((dest) => (
        <CityMarker
          key={dest.name}
          dest={dest}
          onHover={onHoverDest}
          onLeave={onLeaveDest}
          onClick={onClickDest}
          isHovered={hoveredDest?.name === dest.name}
        />
      ))}

      {/* Route arcs (example routes) */}
      <RouteArc from={DESTINATIONS[2]} to={DESTINATIONS[0]} progress={1} />  {/* Rome → Paris */}
      <RouteArc from={DESTINATIONS[0]} to={DESTINATIONS[1]} progress={0.7} /> {/* Paris → Tokyo */}
    </group>
  );
}

/* ── Scene Lighting ─────────────────────────────────────────── */
function SceneLighting() {
  return (
    <>
      <ambientLight intensity={0.3} color="#F5F1E8" />
      <directionalLight position={[4, 3, 2]} intensity={1.2} color="#F5F1E8" />
      <directionalLight position={[-3, -1, -2]} intensity={0.2} color="#D8C8AA" />
      <pointLight position={[0, 4, 0]} intensity={0.4} color="#B86B4B" distance={8} />
    </>
  );
}

/* ── Loading Fallback ───────────────────────────────────────── */
function GlobeLoader() {
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: '#10261F' }}>
      <div className="text-center space-y-4">
        <div
          className="w-16 h-16 rounded-full border-2 mx-auto animate-spin-slow"
          style={{ borderColor: 'rgba(216,200,170,0.3)', borderTopColor: '#D8C8AA' }}
        />
        <p className="text-xs tracking-widest uppercase" style={{ color: '#D8C8AA' }}>
          Loading world…
        </p>
      </div>
    </div>
  );
}

/* ── Device capabilities ────────────────────────────────────── */
// Read once when the globe appears; neither is watched for changes.
const subscribeToNothing = () => () => {};

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let webglSupport: boolean | undefined;
function hasWebGL() {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement('canvas');
      webglSupport = Boolean(canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

/* ── Main Export ────────────────────────────────────────────── */
interface ImmersiveGlobeProps {
  onCitySelect?: (dest: Destination) => void;
}

export function ImmersiveGlobe({ onCitySelect }: ImmersiveGlobeProps) {
  const [hoveredDest, setHoveredDest] = useState<Destination | null>(null);
  const [selectedDest, setSelectedDest] = useState<Destination | null>(null);
  const webglOk = useSyncExternalStore(subscribeToNothing, hasWebGL, () => true);
  const reducedMotion = useSyncExternalStore(subscribeToNothing, prefersReducedMotion, () => false);

  const handleCityClick = (dest: Destination) => {
    setSelectedDest(dest);
    onCitySelect?.(dest);
  };

  if (!webglOk || reducedMotion) {
    return (
      <div className="absolute inset-0 flex items-center justify-center" style={{ background: '#10261F' }}>
        <div className="text-center space-y-6 px-8">
          {/* Static SVG globe fallback */}
          <svg viewBox="0 0 200 200" width="180" height="180" className="mx-auto opacity-60">
            <circle cx="100" cy="100" r="90" fill="#1C3D2E" stroke="#D8C8AA" strokeWidth="1.5" />
            <ellipse cx="100" cy="100" rx="90" ry="35" fill="none" stroke="#2A5040" strokeWidth="1" />
            <ellipse cx="100" cy="100" rx="50" ry="90" fill="none" stroke="#2A5040" strokeWidth="1" />
            <circle cx="100" cy="100" r="90" fill="none" stroke="#D8C8AA" strokeWidth="1.5" />
            {DESTINATIONS.slice(0, 6).map((d) => {
              const x = 100 + (d.lng / 180) * 70;
              const y = 100 - (d.lat / 90) * 60;
              return (
                <circle key={d.name} cx={x} cy={y} r="4" fill="#B86B4B" opacity="0.9" />
              );
            })}
          </svg>
          <p className="text-sm font-medium" style={{ color: '#D8C8AA' }}>
            {DESTINATIONS.length} destinations awaiting your journey
          </p>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<GlobeLoader />}>
      <Canvas
        camera={{ position: [0, 0, 2.8], fov: 45 }}
        gl={{ antialias: true, alpha: false }}
        style={{ background: '#10261F' }}
        dpr={[1, 2]}
      >
        <SceneLighting />
        <Stars radius={80} depth={50} count={2000} factor={3} saturation={0} fade speed={0.5} />

        <Earth
          onHoverDest={setHoveredDest}
          onLeaveDest={() => setHoveredDest(null)}
          onClickDest={handleCityClick}
          hoveredDest={hoveredDest}
        />

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          minPolarAngle={Math.PI * 0.25}
          maxPolarAngle={Math.PI * 0.75}
          rotateSpeed={0.3}
          autoRotate={false}
        />
      </Canvas>

      {/* Selected destination info panel */}
      {selectedDest && (
        <div
          className="absolute bottom-8 left-1/2 -translate-x-1/2 px-6 py-4 rounded-2xl text-center animate-fade-up shadow-2xl"
          style={{
            background: 'rgba(16,38,31,0.95)',
            border: '1px solid rgba(216,200,170,0.25)',
            backdropFilter: 'blur(12px)',
            minWidth: '240px',
          }}
        >
          <p className="font-display text-xl font-bold" style={{ color: '#F5F1E8' }}>{selectedDest.name}</p>
          <p className="text-xs mt-0.5 mb-2" style={{ color: '#D8C8AA' }}>{selectedDest.country}</p>
          <p className="text-xs italic mb-3" style={{ color: '#8A8075' }}>&quot;{selectedDest.tagline}&quot;</p>
          <button
            onClick={() => setSelectedDest(null)}
            className="text-xs px-4 py-1.5 rounded-lg font-semibold transition-colors"
            style={{ background: 'var(--terracotta)', color: 'var(--warm-ivory)' }}
          >
            Add to Trip →
          </button>
        </div>
      )}
    </Suspense>
  );
}

export { DESTINATIONS };
export type { Destination };
