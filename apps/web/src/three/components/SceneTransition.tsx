import React from "react";
import { motion } from "framer-motion";

interface SceneTransitionProps {
  transitionKey: string;
  reducedMotion?: boolean;
  children: React.ReactNode;
}

export function SceneTransition({ transitionKey, reducedMotion = false, children }: SceneTransitionProps) {
  if (reducedMotion) {
    return <div>{children}</div>;
  }
  return (
    <motion.div
      key={transitionKey}
      initial={{ opacity: 0, y: 8, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
