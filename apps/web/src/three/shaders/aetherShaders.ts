export const CORE_ENERGY_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;

  void main() {
    vUv = uv;
    float pulse = sin(position.y * 5.0 + uTime * 2.6) * 0.03 * uIntensity;
    vec3 displaced = position + normal * pulse;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CORE_ENERGY_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uIntensity;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.4);
    float scan = 0.5 + 0.5 * sin(vUv.y * 42.0 - uTime * 3.8);
    vec3 col = mix(uSecondaryColor, uPrimaryColor, fresnel);
    col += uPrimaryColor * scan * 0.22 * uIntensity;
    float alpha = clamp(0.28 + fresnel * 0.68, 0.18, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const HOLO_FLOOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const HOLO_FLOOR_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uColor;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ring1 = smoothstep(0.02, 0.0, abs(r - 0.85));
    float ring2 = smoothstep(0.015, 0.0, abs(r - 0.58));
    float sweep = 0.5 + 0.5 * sin(atan(p.y, p.x) * 6.0 - uTime * 1.4);
    float alpha = (ring1 * 0.65 + ring2 * 0.45 * sweep) * step(r, 0.98);
    gl_FragColor = vec4(uColor, alpha);
  }
`;
