import { useEffect, useRef } from "react";
import * as THREE from "three";

interface Props {
  enabled?: boolean;
  reducedMotion?: boolean;
  performanceMode?: boolean;
  accentHex?: string;
}

export function ParticleBackground({
  enabled = false,
  reducedMotion = false,
  performanceMode = false,
  accentHex = "#00E5FF",
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled || reducedMotion || performanceMode) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
      camera.position.z = 16;

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);
      el.appendChild(renderer.domElement);

      const count = 260;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 34;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 16;
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color: new THREE.Color(accentHex),
        size: 0.085,
        transparent: true,
        opacity: 0.48,
      });
      const points = new THREE.Points(geom, mat);
      scene.add(points);

      // Subtle tilted floor hologram ring (Image 1 & 3 projection dais)
      const ringGeom = new THREE.RingGeometry(4.2, 4.35, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(accentHex),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14,
      });
      const floorRing = new THREE.Mesh(ringGeom, ringMat);
      floorRing.rotation.x = Math.PI / 2.2;
      floorRing.position.y = -4.2;
      scene.add(floorRing);

      let frameId = 0;
      let active = true;
      const animate = () => {
        if (!active || !renderer) return;
        points.rotation.y += 0.0007;
        points.rotation.x += 0.00025;
        floorRing.rotation.z += 0.002;
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(animate);
      };
      frameId = requestAnimationFrame(animate);

      const onResize = () => {
        if (!renderer) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener("resize", onResize);

      return () => {
        active = false;
        cancelAnimationFrame(frameId);
        window.removeEventListener("resize", onResize);
        geom.dispose();
        mat.dispose();
        ringGeom.dispose();
        ringMat.dispose();
        renderer?.dispose();
        if (renderer?.domElement && el.contains(renderer.domElement)) {
          el.removeChild(renderer.domElement);
        }
      };
    } catch {
      return undefined;
    }
  }, [reducedMotion, performanceMode, accentHex]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-80"
    />
  );
}
