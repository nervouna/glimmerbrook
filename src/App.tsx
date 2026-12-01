import { useEffect, useRef } from 'react';
import { PALETTE } from './content/palette';
import { GameApp } from './game/GameApp';
import { ConnectedArrivalLetterModal } from './ui/ArrivalLetterModal';
import { ConnectedBulletinModal } from './ui/BulletinModal';
import { ConnectedCavernElevatorModal } from './ui/CavernElevatorModal';
import { ConnectedCelebrationOverlay } from './ui/CelebrationOverlay';
import { ConnectedChestModal } from './ui/ChestModal';
import { DayEndLedger } from './ui/DayEndLedger';
import { ConnectedDialogueBox } from './ui/DialogueBox';
import { ConnectedFestivalModal } from './ui/FestivalModal';
import { ConnectedFishingOverlay } from './ui/FishingOverlay';
import { ConnectedHeartEventModal } from './ui/HeartEventModal';
import { HUD } from './ui/HUD';
import { ConnectedJournalModal } from './ui/JournalModal';
import { ConnectedKitchenModal } from './ui/KitchenModal';
import { PauseSaveModal } from './ui/PauseSaveModal';
import { ConnectedPhotoModeOverlay } from './ui/PhotoModeOverlay';
import { ConnectedRestorationModal } from './ui/RestorationModal';
import { ConnectedShopModal } from './ui/ShopModal';
import { ConnectedTitleDiorama } from './ui/TitleDiorama';
import { ConnectedWindmillModal } from './ui/WindmillModal';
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
      <ConnectedTitleDiorama />
      <ConnectedArrivalLetterModal />
      <ConnectedPhotoModeOverlay />
      <ConnectedFishingOverlay />
      <ConnectedDialogueBox />
      <ConnectedHeartEventModal />
      <ConnectedBulletinModal />
      <ConnectedShopModal />
      <ConnectedJournalModal />
      <ConnectedChestModal />
      <ConnectedRestorationModal />
      <ConnectedCavernElevatorModal />
      <ConnectedWindmillModal />
      <ConnectedKitchenModal />
      <ConnectedCelebrationOverlay />
      <ConnectedFestivalModal />
      <DayEndLedger />
      <PauseSaveModal />
      <ConnectedWorldMapModal />
    </div>
  );
}
