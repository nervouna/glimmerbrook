import { GuestSong } from './ui/GuestSong';
import { useEffect, useRef } from 'react';
import { PALETTE } from './content/palette';
import { GameApp } from './game/GameApp';
import { useGameStore } from './game/store';
import { resolveWallpaperConfig } from './game/wallpaperConfig';
import { ConnectedArrivalLetterModal } from './ui/ArrivalLetterModal';
import { ConnectedBulletinModal } from './ui/BulletinModal';
import { ConnectedCavernElevatorModal } from './ui/CavernElevatorModal';
import { ConnectedCelebrationOverlay } from './ui/CelebrationOverlay';
import { ConnectedChestModal } from './ui/ChestModal';
import { ConnectedCurioDisplayModal } from './ui/CurioDisplayModal';
import { DayEndLedger } from './ui/DayEndLedger';
import { ConnectedDialogueBox } from './ui/DialogueBox';
import { ConnectedFestivalModal } from './ui/FestivalModal';
import { ConnectedFishingOverlay } from './ui/FishingOverlay';
import { ConnectedHeartEventModal } from './ui/HeartEventModal';
import { GardenPalette } from './ui/GardenPalette';
import { HUD } from './ui/HUD';
import { ConnectedJournalModal } from './ui/JournalModal';
import { ConnectedKitchenModal } from './ui/KitchenModal';
import { PauseSaveModal } from './ui/PauseSaveModal';
import { ConnectedPhotoModeOverlay } from './ui/PhotoModeOverlay';
import { ConnectedRestBenchOverlay } from './ui/RestBenchOverlay';
import { ConnectedRestorationModal } from './ui/RestorationModal';
import { ConnectedShopModal } from './ui/ShopModal';
import { ConnectedTitleDiorama } from './ui/TitleDiorama';
import { ConnectedTouchControls } from './ui/TouchControls';
import { ConnectedWindmillModal } from './ui/WindmillModal';
import { ConnectedWorldMapModal } from './ui/WorldMapModal';

const WALLPAPER_MODE =
  typeof window !== 'undefined' && resolveWallpaperConfig(window.location.search) !== null;

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const accessibility = useGameStore((s) => s.accessibility);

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
      data-font-scale={accessibility.fontScale}
      data-high-contrast={accessibility.highContrast ? 'true' : 'false'}
      data-reduced-motion={accessibility.reducedMotion ? 'true' : 'false'}
      style={{ backgroundColor: PALETTE.nightAmbient }}
    >
      <div ref={mountRef} id="glimmer-canvas-mount" className="glimmer-canvas-mount" />
      {!WALLPAPER_MODE && <GameOverlays />}
    </div>
  );
}

function GameOverlays() {
  const editing = useGameStore((s) => s.garden !== null);
  const singing = useGameStore((s) => s.guest !== null);
  if (singing) return <GuestSong />;
  if (editing) return <GardenPalette />;
  return (
    <>
      <HUD />
      <ConnectedTouchControls />
      <ConnectedTitleDiorama />
      <ConnectedArrivalLetterModal />
      <ConnectedPhotoModeOverlay />
      <ConnectedRestBenchOverlay />
      <ConnectedFishingOverlay />
      <ConnectedDialogueBox />
      <ConnectedHeartEventModal />
      <ConnectedBulletinModal />
      <ConnectedShopModal />
      <ConnectedJournalModal />
      <ConnectedChestModal />
      <ConnectedCurioDisplayModal />
      <ConnectedRestorationModal />
      <ConnectedCavernElevatorModal />
      <ConnectedWindmillModal />
      <ConnectedKitchenModal />
      <ConnectedCelebrationOverlay />
      <ConnectedFestivalModal />
      <DayEndLedger />
      <PauseSaveModal />
      <ConnectedWorldMapModal />
    </>
  );
}
