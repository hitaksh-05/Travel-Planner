'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface DestinationPin {
  name: string;
  lat: number;
  lng: number;
  country: string;
}

const FEATURED_PINS: DestinationPin[] = [
  { name: 'Paris', lat: 48.8566, lng: 2.3522, country: 'France' },
  { name: 'Tokyo', lat: 35.6762, lng: 139.6503, country: 'Japan' },
  { name: 'Rome', lat: 41.9028, lng: 12.4964, country: 'Italy' },
  { name: 'New York', lat: 40.7128, lng: -74.006, country: 'USA' },
  { name: 'Bali', lat: -8.4095, lng: 115.1889, country: 'Indonesia' },
  { name: 'London', lat: 51.5074, lng: -0.1278, country: 'UK' },
];

function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);

  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);

  return new THREE.Vector3(x, y, z);
}

export function Globe3D() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hasWebGL, setHasWebGL] = useState<boolean>(true);
  const [activeCity, setActiveCity] = useState<string>('Paris');

  useEffect(() => {
    // Check prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 400;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      container.appendChild(renderer.domElement);
    } catch {
      setHasWebGL(false);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.z = 2.9;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xf8e7c9, 1.2);
    dirLight.position.set(5, 3, 5);
    scene.add(dirLight);

    // Globe Core (Emerald Ink theme)
    const globeRadius = 1.0;
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Sphere
    const sphereGeo = new THREE.SphereGeometry(globeRadius, 48, 48);
    const sphereMat = new THREE.MeshPhongMaterial({
      color: 0x064e3b, // Emerald Ink
      emissive: 0x032d22,
      specular: 0xf8e7c9,
      shininess: 25,
      transparent: true,
      opacity: 0.95,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    globeGroup.add(sphere);

    // Wireframe Grid Overlay for sleek cartography look
    const wireframeGeo = new THREE.SphereGeometry(globeRadius * 1.002, 24, 24);
    const wireframeMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.15,
    });
    const wireframe = new THREE.Mesh(wireframeGeo, wireframeMat);
    globeGroup.add(wireframe);

    // Atmosphere Glow
    const atmosphereGeo = new THREE.SphereGeometry(globeRadius * 1.15, 32, 32);
    const atmosphereMat = new THREE.MeshBasicMaterial({
      color: 0xf8e7c9,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide,
    });
    const atmosphere = new THREE.Mesh(atmosphereGeo, atmosphereMat);
    globeGroup.add(atmosphere);

    // City Pins
    const pinGroup = new THREE.Group();
    globeGroup.add(pinGroup);

    const pinCoords: THREE.Vector3[] = [];

    FEATURED_PINS.forEach((pin) => {
      const pos = latLngToVector3(pin.lat, pin.lng, globeRadius * 1.01);
      pinCoords.push(pos);

      // Pin Mesh
      const pinGeo = new THREE.SphereGeometry(0.024, 16, 16);
      const pinMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b }); // Amber Gold
      const pinMesh = new THREE.Mesh(pinGeo, pinMat);
      pinMesh.position.copy(pos);
      pinGroup.add(pinMesh);

      // Pulse Halo
      const haloGeo = new THREE.RingGeometry(0.028, 0.045, 16);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xf8e7c9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.6,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.copy(pos);
      haloMesh.lookAt(pos.clone().multiplyScalar(2));
      pinGroup.add(haloMesh);
    });

    // Flight Route Arcs (Paris -> Tokyo, Tokyo -> Bali, Rome -> New York)
    const createArc = (v1: THREE.Vector3, v2: THREE.Vector3) => {
      const mid = v1.clone().add(v2).multiplyScalar(0.5);
      mid.normalize().multiplyScalar(globeRadius * 1.3); // Curve peak

      const curve = new THREE.QuadraticBezierCurve3(v1, mid, v2);
      const points = curve.getPoints(30);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(points);
      const arcMat = new THREE.LineDashedMaterial({
        color: 0xf8e7c9, // Champagne
        dashSize: 0.04,
        gapSize: 0.02,
        linewidth: 2,
        transparent: true,
        opacity: 0.7,
      });
      const line = new THREE.Line(arcGeo, arcMat);
      line.computeLineDistances();
      globeGroup.add(line);
    };

    if (pinCoords.length >= 4) {
      createArc(pinCoords[0], pinCoords[1]); // Paris -> Tokyo
      createArc(pinCoords[1], pinCoords[4]); // Tokyo -> Bali
      createArc(pinCoords[2], pinCoords[3]); // Rome -> NY
    }

    // Mouse Interaction
    let mouseX = 0;
    let mouseY = 0;
    let targetRotationX = 0.2;
    let targetRotationY = 0;

    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / width) * 2 - 1;
      const y = -(((e.clientY - rect.top) / height) * 2 - 1);
      mouseX = x * 0.5;
      mouseY = y * 0.5;
    };

    container.addEventListener('mousemove', onMouseMove);

    // Animation Loop
    let animationFrameId: number;
    let cityRotateTimer = 0;
    let cityIndex = 0;

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      if (!prefersReducedMotion) {
        globeGroup.rotation.y += 0.003;
      }

      // Parallax smooth interpolation
      targetRotationY += (mouseX - targetRotationY) * 0.05;
      targetRotationX += (mouseY - targetRotationX) * 0.05;

      globeGroup.rotation.x = THREE.MathUtils.lerp(globeGroup.rotation.x, targetRotationX, 0.05);

      cityRotateTimer += 1;
      if (cityRotateTimer % 200 === 0) {
        cityIndex = (cityIndex + 1) % FEATURED_PINS.length;
        setActiveCity(FEATURED_PINS[cityIndex].name);
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container || !renderer) return;
      const newW = container.clientWidth;
      const newH = container.clientHeight;
      camera.aspect = newW / newH;
      camera.updateProjectionMatrix();
      renderer.setSize(newW, newH);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('mousemove', onMouseMove);
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  if (!hasWebGL) {
    return (
      <div className="w-full h-[380px] rounded-3xl bg-gradient-to-tr from-emerald-950 to-emerald-900 flex flex-col items-center justify-center p-8 text-center text-champagne border border-emerald-800 shadow-2xl">
        <div className="w-20 h-20 rounded-full bg-emerald-800/60 border border-amber-400 flex items-center justify-center text-3xl mb-4">
          🌍
        </div>
        <h4 className="text-xl font-bold text-white">Global Route Network</h4>
        <p className="text-xs text-stone-300 max-w-xs mt-2">
          Interactive multi-city visualizer connected to real global airport routing.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[400px] sm:h-[460px] flex items-center justify-center select-none">
      {/* 3D Canvas Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Floating Active City HUD Pill */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-stone-900/80 backdrop-blur-md border border-emerald-600/40 px-4 py-2 rounded-2xl flex items-center gap-3 text-xs text-white shadow-xl shadow-emerald-950/50">
        <div className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
        <span className="font-semibold text-stone-300">Live Destination:</span>
        <span className="font-bold text-amber-300">{activeCity}</span>
        <span className="text-[10px] text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-800">
          3D Route Engine
        </span>
      </div>
    </div>
  );
}
