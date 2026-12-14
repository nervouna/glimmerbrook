import { GuestSong } from './ui/GuestSong';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PALETTE } from './content/palette';
import { EXAMPLE_POSTCARD } from './content/postcard';
import { GameApp } from './game/GameApp';
import { capturePostcard, encodePostcard, resolvePostcard } from './game/postcard';
import { gameStore, useGameStore } from './game/store';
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
import { ComposePostcard, PostcardViewer } from './ui/PostcardViewer';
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

function currentPostcard() {
  if (typeof window === 'undefined') return null;
  const { search, hash, href } = window.location;
  return resolvePostcard(search, hash, href);
}

export function App() {
  const [card, setCard] = useState(currentPostcard);
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    function visit() {
      if (!card && !gameStore.getState().titleScreenOpen) return;
      const next = currentPostcard();
      if (card && !next) setReturning(true);
      setCard(next);
    }
    window.addEventListener('hashchange', visit);
    return () => window.removeEventListener('hashchange', visit);
  }, [card]);

  function leave() {
    if (window.location.hash.startsWith('#wildsong')) {
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
    }
    setReturning(true);
    setCard(null);
  }

  if (card) {
    const key = card === 'invalid' ? card : encodePostcard(card);
    return <PostcardViewer key={key} card={card} onLeave={leave} />;
  }

  function example() {
    setCard(resolvePostcard('', encodePostcard(EXAMPLE_POSTCARD)));
  }

  return <Valley returning={returning} onExample={example} />;
}

function Valley({ returning, onExample }: { returning: boolean; onExample: () => void }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const game = useRef<GameApp | null>(null);
  const accessibility = useGameStore((s) => s.accessibility);

  useLayoutEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { audioMuted, musicVolume, masterVolume, sfxVolume } = gameStore.getState();
    const app = new GameApp(container, 1024);
    game.current = app;
    if (returning) {
      const { audioEngine } = app.sceneManager;
      audioEngine.setMuted(audioMuted);
      audioEngine.setMasterVolume(masterVolume);
      audioEngine.setMusicVolume(musicVolume);
      audioEngine.setSfxVolume(sfxVolume);
      gameStore.getState().setAudioState({ muted: audioMuted, musicVolume, masterVolume, sfxVolume });
    }
    return () => {
      game.current = null;
      app.dispose();
    };
  }, [returning]);

  function compose() {
    const { actions, garden } = gameStore.getState();
    const score = garden?.score;
    if (!game.current || !actions || !score || score.saving || score.mode === 'concert') return null;
    void actions.scoreCommand(score, 'stop');
    return {
      card: capturePostcard(game.current.world, score),
      audio: game.current.sceneManager.audioEngine,
    };
  }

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
      {!WALLPAPER_MODE && (
        <ComposePostcard.Provider value={compose}>
          <GameOverlays onExample={onExample} returning={returning} />
        </ComposePostcard.Provider>
      )}
    </div>
  );
}

function GameOverlays({ onExample, returning }: { onExample: () => void; returning: boolean }) {
  const editing = useGameStore((s) => s.garden !== null);
  const singing = useGameStore((s) => s.guest !== null);
  if (singing) return <GuestSong />;
  if (editing) return <GardenPalette />;
  return (
    <>
      <HUD />
      <ConnectedTouchControls />
      <ConnectedTitleDiorama onExample={onExample} returning={returning} />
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
