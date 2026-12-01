import { useEffect, useRef } from 'react';
import { PALETTE } from './content/palette';
import { GameApp } from './game/GameApp';
import { ConnectedBulletinModal } from './ui/BulletinModal';
import { DayEndLedger } from './ui/DayEndLedger';
import { ConnectedDialogueBox } from './ui/DialogueBox';
import { ConnectedFishingOverlay } from './ui/FishingOverlay';
import { HUD } from './ui/HUD';
import { PauseSaveModal } from './ui/PauseSaveModal';
import { ConnectedWorldMapModal } from './ui/WorldMapModal';

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const app = new GameApp(container, 1024);
    return () => {
      app.dispose();
    };
  }, []);

  return (
    <div
      className="glimmer-viewport"
      data-testid="glimmer-app"
      style={{ backgroundColor: PALETTE.nightAmbient }}
    >
      <div ref={mountRef} id="glimmer-canvas-mount" className="glimmer-canvas-mount" />
      <HUD />
      <ConnectedFishingOverlay />
      <ConnectedDialogueBox />
      <ConnectedBulletinModal />
      <DayEndLedger />
      <PauseSaveModal />
      <ConnectedWorldMapModal />
    </div>
  );
}
