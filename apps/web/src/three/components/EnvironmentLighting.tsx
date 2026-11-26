interface EnvironmentLightingProps {
  primaryColor?: string;
  secondaryColor?: string;
  intensity?: number;
}

export function EnvironmentLighting({
  primaryColor = "#00E5FF",
  secondaryColor = "#FF5500",
  intensity = 1.0,
}: EnvironmentLightingProps) {
  return (
    <>
      <ambientLight intensity={0.45 * intensity} color="#A6D8F0" />
      <directionalLight position={[4, 6, 5]} intensity={1.15 * intensity} color="#EAF7FF" />
      <pointLight position={[-3.5, 2.2, 3]} intensity={1.6 * intensity} color={primaryColor} distance={14} />
      <pointLight position={[3.5, -2.0, 2.5]} intensity={0.9 * intensity} color={secondaryColor} distance={12} />
    </>
  );
}
