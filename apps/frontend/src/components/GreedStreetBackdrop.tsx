import React from 'react';

/**
 * Lightweight zero-SVG ambient backdrop for high FPS across desktop, tablet, and mobile.
 * Adapts automatically to Dark Green, Material Light, and Pitch-Black AMOLED modes via CSS.
 */
export const GreedStreetBackdrop: React.FC = () => {
  return (
    <div
      className="gs-backdrop pointer-events-none fixed inset-0 overflow-hidden z-0"
      style={{
        background:
          'radial-gradient(ellipse at 50% 0%, rgba(16, 185, 129, 0.14) 0%, rgba(12, 16, 34, 0.92) 65%, #070b14 100%)',
      }}
      aria-hidden="true"
    />
  );
};
