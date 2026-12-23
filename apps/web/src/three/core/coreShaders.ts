export const AETHER_CORE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uAudio;
  uniform float uPulseAmp;
  uniform float uPulseFreq;

  void main() {
    vUv = uv;
    vLocalPos = position;

    float waveA = sin(position.y * 8.0 + uTime * uPulseFreq) * cos(position.x * 6.0 - uTime * 1.4);
    float waveB = sin(length(position.xz) * 10.0 - uTime * (uPulseFreq * 0.8));
    float disp = (waveA * 0.6 + waveB * 0.4) * (uPulseAmp + uAudio * 0.08);

    vec3 displaced = position + normal * disp;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const AETHER_CORE_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  uniform float uTime;
  uniform float uIntensity;
  uniform float uAudio;
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uAccentColor;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float ndv = max(dot(n, v), 0.0);
    float fresnel = pow(1.0 - ndv, 2.2);

    // Subtle spherical harmonic latitude & meridian instrumentation lines
    float lat = smoothstep(0.92, 0.99, abs(sin(vLocalPos.y * 18.0 + uTime * 0.45)));
    float lon = smoothstep(0.93, 0.995, abs(sin(atan(vLocalPos.z, vLocalPos.x) * 12.0 - uTime * 0.35)));
    float scanBand = smoothstep(0.0, 1.0, 0.5 + 0.5 * sin(vLocalPos.y * 9.0 - uTime * 3.1));

    // Inner plasma gradient from deep core to luminous rim
    vec3 baseCol = mix(uSecondaryColor, uPrimaryColor, fresnel * 0.9 + 0.12);
    vec3 rimGlow = mix(uPrimaryColor, uAccentColor, pow(fresnel, 3.0)) * (0.65 + uAudio * 0.55);
    vec3 gridCol = uAccentColor * (lat * 0.18 + lon * 0.14) * (0.4 + fresnel * 0.6);
    vec3 scanCol = uPrimaryColor * pow(scanBand, 4.0) * 0.24;

    vec3 finalCol = (baseCol + rimGlow + gridCol + scanCol) * uIntensity;
    float alpha = clamp(0.24 + fresnel * 0.66 + (lat + lon) * 0.08 + uAudio * 0.14, 0.18, 0.96);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export const SCAN_RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SCAN_RING_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uScanSpeed;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform float uSegments;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    // Primary thin precision ring + dashed inner arc
    float outerBand = smoothstep(0.025, 0.0, abs(r - 0.91));
    float innerBand = smoothstep(0.012, 0.0, abs(r - 0.80));
    float segMask = step(0.18, fract((angle + 3.14159265) / 6.2831853 * uSegments));

    // Sweeping scanner arc
    float sweepAngle = mod(angle - uTime * uScanSpeed + 3.14159265, 6.2831853) / 6.2831853;
    float sweepTail = pow(1.0 - sweepAngle, 5.0);
    float arcBand = smoothstep(0.06, 0.0, abs(r - 0.855)) * sweepTail;

    float alpha = (outerBand * 0.52 * segMask + innerBand * 0.25 + arcBand * 0.95) * uOpacity;
    alpha *= smoothstep(1.0, 0.94, r);

    gl_FragColor = vec4(uColor * (1.0 + arcBand * 0.75), alpha);
  }
`;

export const PULSE_WAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const PULSE_WAVE_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  uniform float uProgress;
  uniform vec3 uColor;
  uniform float uOpacity;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ringPos = mix(0.28, 0.98, uProgress);
    float width = mix(0.08, 0.025, uProgress);
    float wave = smoothstep(width, 0.0, abs(r - ringPos));
    float fade = (1.0 - uProgress) * (1.0 - uProgress);
    float alpha = wave * fade * uOpacity;
    gl_FragColor = vec4(uColor * 1.4, alpha);
  }
`;
