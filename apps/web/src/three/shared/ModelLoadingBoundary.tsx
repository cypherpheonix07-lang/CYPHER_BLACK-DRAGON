import React, { Component, Suspense } from "react";
import { FallbackScene } from "./FallbackScene";

interface BoundaryProps {
  fallbackTitle: string;
  fallbackSubtitle?: string;
  accentColor?: string;
  children: React.ReactNode;
}

interface BoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class ThreeErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  constructor(props: BoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <FallbackScene
          title={this.props.fallbackTitle}
          subtitle={this.props.fallbackSubtitle || `3D fallback active: ${this.state.errorMessage}`}
          accentColor={this.props.accentColor}
        />
      );
    }
    return this.props.children;
  }
}

export function ModelLoadingBoundary({
  fallbackTitle,
  fallbackSubtitle,
  accentColor,
  children,
}: BoundaryProps) {
  return (
    <ThreeErrorBoundary
      fallbackTitle={fallbackTitle}
      fallbackSubtitle={fallbackSubtitle}
      accentColor={accentColor}
    >
      <Suspense
        fallback={
          <div
            className="flex min-h-[220px] w-full items-center justify-center rounded border"
            style={{
              borderColor: "rgb(var(--os-border-rgb) / 0.24)",
              backgroundColor: "color-mix(in srgb, var(--os-bg-canvas) 88%, transparent)",
            }}
          >
            <span
              className="font-mono-tech animate-pulse text-[11px] tracking-widest"
              style={{ color: "rgb(var(--os-accent-rgb))" }}
            >
              INITIALIZING 3D TELEMETRY STAGE...
            </span>
          </div>
        }
      >
        {children}
      </Suspense>
    </ThreeErrorBoundary>
  );
}
