'use client';

import { Line, Sphere, Stars } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { PLACES, type Place } from './landing/globePlaces';

const [PARIS, TOKYO, ROME] = PLACES;

/** On a globe of radius 1, just above the surface. */
function toPoint({ lat, lng }: Place): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lng + 180);
  return new THREE.Vector3(
    -Math.sin(phi) * Math.cos(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.sin(theta),
  ).multiplyScalar(1.01);
}

const SEGMENTS = 48;
/** The first `share` of a line from one place to another that rises in the middle. */
function arc(from: Place, to: Place, share: number): THREE.Vector3[] {
  const [start, end] = [toPoint(from), toPoint(to)];
  return Array.from({ length: Math.floor(SEGMENTS * share) + 1 }, (_, i) => {
    const point = new THREE.Vector3().lerpVectors(start, end, i / SEGMENTS);
    return point.setLength(point.length() + 0.35 * Math.sin((Math.PI * i) / SEGMENTS));
  });
}
const ROUTES = [arc(ROME, PARIS, 1), arc(PARIS, TOKYO, 0.7)];

function Earth() {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y += delta * 0.06;
  });
  return (
    <group ref={group}>
      <Sphere args={[1, 64, 64]}>
        <meshPhongMaterial color="#1C3D2E" shininess={20} specular="#2A5040" />
      </Sphere>
      <Sphere args={[1.06, 32, 32]}>
        <meshBasicMaterial color="#10261F" transparent opacity={0.18} side={THREE.BackSide} />
      </Sphere>
      <Sphere args={[1.12, 32, 32]}>
        <meshBasicMaterial color="#D8C8AA" transparent opacity={0.04} side={THREE.BackSide} />
      </Sphere>
      {PLACES.map((place) => (
        <mesh key={place.name} position={toPoint(place)}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshStandardMaterial color="#D8C8AA" emissive="#8A7060" emissiveIntensity={0.6} />
        </mesh>
      ))}
      {ROUTES.map((points, i) => (
        <Line key={i} points={points} color="#B86B4B" lineWidth={1.5} transparent opacity={0.8} />
      ))}
    </group>
  );
}

/** The turning globe. Decoration only. It rests while it is out of sight. */
export function ImmersiveGlobe({ onReady }: { onReady(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className="absolute inset-0">
      <Canvas
        camera={{ position: [0, 0, 2.8], fov: 45 }}
        gl={{ antialias: true, alpha: false }}
        dpr={[1, 2]}
        frameloop={visible ? 'always' : 'never'}
        onCreated={onReady}
      >
        <color attach="background" args={['#10261F']} />
        <ambientLight intensity={0.3} color="#F5F1E8" />
        <directionalLight position={[4, 3, 2]} intensity={1.2} color="#F5F1E8" />
        <directionalLight position={[-3, -1, -2]} intensity={0.2} color="#D8C8AA" />
        <pointLight position={[0, 4, 0]} intensity={0.4} color="#B86B4B" distance={8} />
        <Stars radius={80} depth={50} count={2000} factor={3} saturation={0} fade speed={0.5} />
        <Earth />
      </Canvas>
    </div>
  );
}
