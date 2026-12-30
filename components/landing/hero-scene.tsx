'use client';

import { useRef, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SceneProps {
  animate: boolean;
  fallback: ReactNode;
}

const TAU = Math.PI * 2;

const BLUE = '#4263eb';
const INDIGO = '#6366f1';
const CYAN = '#0891b2';

/* ========================================
   NEURAL NETWORK GEOMETRY
======================================== */

const NODE_COUNT = 180;

const nodes: [number, number, number][] = Array.from(
  { length: NODE_COUNT },
  (_, i) => {
    const y = 1 - (i + 0.5) * (2 / NODE_COUNT);
    const radius = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));

    return [Math.cos(theta) * radius, y, Math.sin(theta) * radius];
  },
);

const nodePositions = new Float32Array(nodes.flat());

const connections: number[] = [];

for (let i = 0; i < nodes.length; i++) {
  for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i];
    const b = nodes[j];

    const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

    if (distance < 0.34) {
      connections.push(...a, ...b);
    }
  }
}

const connectionPositions = new Float32Array(connections);

/* ========================================
   RADIAL HUD INDICATORS
======================================== */

const tickPositions = new Float32Array(
  Array.from({ length: 120 }, (_, i) => {
    const angle = (i / 120) * TAU;
    const inner = 2.1;
    const outer = i % 5 === 0 ? 2.22 : 2.15;

    return [
      Math.cos(angle) * inner,
      Math.sin(angle) * inner,
      0,

      Math.cos(angle) * outer,
      Math.sin(angle) * outer,
      0,
    ];
  }).flat(),
);

/* ========================================
   ROTATING HOLOGRAPHIC RINGS
======================================== */

interface RingProps {
  radius: number;
  width: number;
  segments: number;
  speed: number;
  color: string;
  animate: boolean;
  rotation?: [number, number, number];
  opacity?: number;
}

function HolographicRing({
  radius,
  width,
  segments,
  speed,
  color,
  animate,
  rotation = [0, 0, 0],
  opacity = 0.65,
}: RingProps) {
  const ringRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!animate || !ringRef.current) return;

    ringRef.current.rotation.z += Math.min(delta, 0.05) * speed;
  });

  return (
    <group rotation={rotation}>
      <group ref={ringRef}>
        {Array.from({ length: segments }, (_, i) => (
          <mesh key={i}>
            <ringGeometry
              args={[
                radius,
                radius + width,
                64,
                1,
                (i / segments) * TAU,
                (TAU / segments) * 0.72,
              ]}
            />

            <meshBasicMaterial
              color={color}
              transparent
              opacity={opacity}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ========================================
   CENTRAL NEURAL INTELLIGENCE CORE
======================================== */

function NeuralCore({ animate }: { animate: boolean }) {
  const coreRef = useRef<THREE.Group>(null);
  const timeRef = useRef(0);

  useFrame((_, delta) => {
    if (!animate || !coreRef.current) return;

    timeRef.current += Math.min(delta, 0.05);

    const time = timeRef.current;

    coreRef.current.rotation.y = time * 0.25;

    coreRef.current.rotation.x = 0.2 + Math.sin(time * 0.4) * 0.15;

    const pulse = 1 + Math.sin(time * 1.7) * 0.035;

    coreRef.current.scale.setScalar(pulse);
  });

  return (
    <group ref={coreRef} rotation={[0.2, 0, 0]}>
      {/* Transparent central sphere */}

      <mesh>
        <sphereGeometry args={[0.97, 40, 40]} />

        <meshBasicMaterial
          color='#a5b4fc'
          transparent
          opacity={0.07}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Neural connections */}

      <lineSegments>
        <bufferGeometry>
          <bufferAttribute
            attach='attributes-position'
            args={[connectionPositions, 3]}
          />
        </bufferGeometry>

        <lineBasicMaterial
          color={BLUE}
          transparent
          opacity={0.4}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>

      {/* Neural particles */}

      <points>
        <bufferGeometry>
          <bufferAttribute
            attach='attributes-position'
            args={[nodePositions, 3]}
          />
        </bufferGeometry>

        <pointsMaterial
          color={BLUE}
          size={0.045}
          sizeAttenuation
          transparent
          opacity={0.95}
          depthWrite={false}
          toneMapped={false}
        />
      </points>

      {/* Inner energy structure */}

      <mesh rotation={[0.4, 0.2, 0]}>
        <icosahedronGeometry args={[0.66, 2]} />

        <meshBasicMaterial
          color={INDIGO}
          wireframe
          transparent
          opacity={0.2}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Intelligence nucleus */}

      <mesh>
        <sphereGeometry args={[0.19, 24, 24]} />

        <meshBasicMaterial
          color={BLUE}
          transparent
          opacity={0.55}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/* ========================================
   HOLOGRAPHIC SYSTEM
======================================== */

function IntelligenceSystem({ animate }: { animate: boolean }) {
  const hudRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!animate || !hudRef.current) return;

    hudRef.current.rotation.z += Math.min(delta, 0.05) * 0.035;
  });

  return (
    <>
      <NeuralCore animate={animate} />

      <HolographicRing
        radius={1.2}
        width={0.025}
        segments={8}
        speed={0.25}
        color={CYAN}
        animate={animate}
        rotation={[0.35, 0.25, 0]}
      />

      <HolographicRing
        radius={1.45}
        width={0.045}
        segments={6}
        speed={-0.18}
        color={BLUE}
        animate={animate}
      />

      <HolographicRing
        radius={1.65}
        width={0.018}
        segments={12}
        speed={0.12}
        color={INDIGO}
        animate={animate}
        opacity={0.55}
      />

      <HolographicRing
        radius={1.88}
        width={0.035}
        segments={4}
        speed={-0.08}
        color={BLUE}
        animate={animate}
      />

      {/* Three-dimensional orbital paths */}

      <HolographicRing
        radius={1.75}
        width={0.018}
        segments={3}
        speed={0.35}
        color={CYAN}
        animate={animate}
        rotation={[1.1, 0.3, 0.4]}
      />

      <HolographicRing
        radius={1.6}
        width={0.02}
        segments={4}
        speed={-0.22}
        color={INDIGO}
        animate={animate}
        rotation={[0.8, 0.9, -0.3]}
      />

      {/* Outer measurement ring */}

      <group ref={hudRef}>
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute
              attach='attributes-position'
              args={[tickPositions, 3]}
            />
          </bufferGeometry>

          <lineBasicMaterial
            color={INDIGO}
            transparent
            opacity={0.5}
            depthWrite={false}
            toneMapped={false}
          />
        </lineSegments>
      </group>
    </>
  );
}

/* ========================================
   MAIN THREE.JS CANVAS
======================================== */

export default function HeroScene({ animate, fallback }: SceneProps) {
  return (
    <Canvas
      camera={{
        position: [0, 0, 7],
        fov: 42,
      }}
      dpr={[1, 1.5]}
      frameloop={animate ? 'always' : 'demand'}
      fallback={fallback}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      }}>
      <IntelligenceSystem animate={animate} />
    </Canvas>
  );
}
