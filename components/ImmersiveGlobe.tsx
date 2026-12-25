'use client';

import { Line, Stars } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { PLACES, type Place } from './landing/globePlaces';
import { landDots } from './landing/land';

const [PARIS, TOKYO, ROME, BALI, NEW_YORK, , CAPE_TOWN] = PLACES;

/** On a globe of radius 1, `lift` above its middle. */
function toPoint({ lat, lng }: { lat: number; lng: number }, lift = 1.01): THREE.Vector3 {
  return new THREE.Vector3().setFromSphericalCoords(lift, THREE.MathUtils.degToRad(90 - lat), THREE.MathUtils.degToRad(lng));
}

const SEGMENTS = 64;
/** The way over the surface from one place to another, rising in the middle. */
function arc(from: Place, to: Place): THREE.Vector3[] {
  const [start, end] = [toPoint(from, 1), toPoint(to, 1)];
  const angle = start.angleTo(end);
  const axis = new THREE.Vector3().crossVectors(start, end).normalize();
  return Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const share = i / SEGMENTS;
    return start
      .clone()
      .applyAxisAngle(axis, angle * share)
      .setLength(1.01 + 0.18 * angle * Math.sin(Math.PI * share));
  });
}
/** One long journey, stop by stop. */
const ROUTES = [
  arc(NEW_YORK, PARIS),
  arc(PARIS, ROME),
  arc(ROME, CAPE_TOWN),
  arc(ROME, TOKYO),
  arc(TOKYO, BALI),
];

const GRID = [-60, -30, 0, 30, 60].map((lat) => Array.from({ length: 73 }, (_, i) => toPoint({ lat, lng: i * 5 }, 1.002))).concat(
  Array.from({ length: 6 }, (_, m) => Array.from({ length: 73 }, (_, i) => toPoint({ lat: i * 5, lng: m * 30 }, 1.002))),
);

/** The glow of the air: stronger towards the rim of a slightly larger ball. */
const AIR = {
  vertexShader: `varying vec3 vNormal;
    void main() { vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 vNormal;
    void main() { float rim = pow(max(0.0, 0.72 - dot(vNormal, vec3(0.0, 0.0, 1.0))), 3.0); gl_FragColor = vec4(1.0, 0.62, 0.36, 1.0) * rim; }`,
};

function Land() {
  const positions = useMemo(() => new Float32Array(landDots(2.6).flatMap((dot) => toPoint(dot, 1.006).toArray())), []);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#F3C9B4" size={0.018} sizeAttenuation />
    </points>
  );
}

/** A bright point that travels along a route, again and again. */
function Traveller({ route, offset, paused }: { route: THREE.Vector3[]; offset: number; paused: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  // Its own time, so that it goes on from where it was paused.
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    if (!paused) elapsed.current += Math.min(delta, 0.1);
    const at = ((elapsed.current * 0.22 + offset) % 1) * SEGMENTS;
    const i = Math.min(Math.floor(at), SEGMENTS - 1);
    mesh.current?.position.lerpVectors(route[i], route[i + 1], at - i);
  });
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[0.022, 12, 12]} />
      <meshBasicMaterial color="#FFE7C2" />
    </mesh>
  );
}

/** Europe and Asia face the visitor at first. */
const FIRST_TURN = THREE.MathUtils.degToRad(-35);

function Earth({ paused }: { paused: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    // The first frame after a rest would otherwise jump.
    if (group.current && !paused) group.current.rotation.y += Math.min(delta, 0.1) * 0.07;
  });
  return (
    <group ref={group} rotation={[0, FIRST_TURN, 0]}>
      <mesh>
        <sphereGeometry args={[1, 64, 64]} />
        <meshPhongMaterial color="#4A3247" emissive="#1F1420" shininess={14} specular="#A8667A" />
      </mesh>
      {GRID.map((points, i) => (
        <Line key={i} points={points} color="#F7D9C6" lineWidth={1} transparent opacity={0.09} />
      ))}
      <Land />
      {PLACES.map((place) => (
        <group key={place.name} position={toPoint(place, 1.012)}>
          <mesh>
            <sphereGeometry args={[0.02, 12, 12]} />
            <meshBasicMaterial color="#F39419" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.045, 16, 16]} />
            <meshBasicMaterial color="#F39419" transparent opacity={0.25} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {ROUTES.map((points, i) => (
        <group key={i}>
          <Line points={points} color="#F39419" lineWidth={2} transparent opacity={0.75} />
          <Traveller route={points} offset={i / ROUTES.length} paused={paused} />
        </group>
      ))}
    </group>
  );
}

/**
 * The camera comes closer as the globe scrolls into view, and leans with the
 * pointer, so that the globe feels near.
 */
function Flight({ box }: { box: { current: HTMLDivElement | null } }) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = ({ clientX, clientY }: PointerEvent) => {
      pointer.current = { x: clientX / window.innerWidth - 0.5, y: clientY / window.innerHeight - 0.5 };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  useFrame(({ camera }, delta) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    // 0 while below the screen, 1 once its middle is at the middle of the screen.
    const near = THREE.MathUtils.clamp((window.innerHeight - rect.top) / ((window.innerHeight + rect.height) / 2), 0, 1);
    const distance = 5.6 - 2.3 * near * (2 - near);
    const target = new THREE.Vector3(pointer.current.x * 1.1, 0.5 - pointer.current.y * 0.7, distance).setLength(distance);
    camera.position.lerp(target, Math.min(1, delta * 3));
    camera.lookAt(0, 0, 0);
  });
  return null;
}

/** The turning globe. Decoration only. It rests while it is out of sight or paused. */
export function ImmersiveGlobe({ onReady, paused }: { onReady(): void; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className="absolute inset-0 [mask-image:radial-gradient(closest-side,#000_88%,transparent_108%)]">
      <Canvas
        camera={{ position: [0, 0.5, 5], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 2]}
        // Paused, it is only drawn again when it has to be, such as after a new size.
        frameloop={!visible ? 'never' : paused ? 'demand' : 'always'}
        onCreated={onReady}
      >
        <ambientLight intensity={0.9} color="#F7D9C6" />
        <directionalLight position={[4, 3, 3]} intensity={1.8} color="#FFD9B0" />
        <directionalLight position={[-4, -1, -2]} intensity={0.8} color="#B58AC0" />
        <Stars radius={60} depth={40} count={1400} factor={3} saturation={0} fade speed={paused ? 0 : 0.6} />
        <Flight box={box} />
        <Earth paused={paused} />
        <mesh scale={1.17}>
          <sphereGeometry args={[1, 64, 64]} />
          <shaderMaterial {...AIR} side={THREE.BackSide} blending={THREE.AdditiveBlending} transparent depthWrite={false} />
        </mesh>
      </Canvas>
    </div>
  );
}
