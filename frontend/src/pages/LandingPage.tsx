import React from 'react';
import { VantaRiftLandingPage } from '../shaders/aura-weekly-november-2026/VantaRiftLandingPage';
import '../shaders/threeui.css';

export const LandingPage: React.FC = () => {
  return (
    <div className="shader-frame" style={{ width: '100%', height: '100vh', minHeight: '100vh' }}>
      <VantaRiftLandingPage style={{ width: '100%', height: '100%' }} />
    </div>
  );
};
