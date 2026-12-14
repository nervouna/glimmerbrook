import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { MAX_BPM, MIN_BPM, STEPS } from '../content/gardenScore';
import { NPCS, NPC_IDS } from '../content/npcs';
import type { ScoreCommand, ScoreView } from '../game/ScoreStudio';
import { useGameStore } from '../game/store';
import { DICTIONARIES } from '../i18n';
import { postcardText } from '../i18n/postcard';
import { GardenIcon } from './GardenIcon';
import { GuestPortrait } from './GuestPortrait';
import { ComposePostcard, PostcardViewer, type PostcardPreview } from './PostcardViewer';
import { ScoreRoll, type ScoreCursor } from './ScoreRoll';
import './score.css';

const COMPACT = '(max-width: 959px), (max-height: 680px)';

export function ScoreBox({ view }: { view: ScoreView }) {
  const compose = useContext(ComposePostcard);
  const [preview, setPreview] = useState<PostcardPreview | null>(null);
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(COMPACT).matches);
  const [arranging, setArranging] = useState(false);
  const [cursor, setCursor] = useState<ScoreCursor>({ step: 0, pitch: 1 });
  const editor = useRef<HTMLElement>(null);
  const postcard = useRef<HTMLButtonElement>(null);
  const resizeFocus = useRef<HTMLElement | null>(null);
  const returning = useRef(false);
  const locale = useGameStore((s) => s.locale);
  const muted = useGameStore((s) => s.audioMuted);
  const slot = useGameStore((s) => s.activeSaveSlot);
  const actions = useGameStore((s) => s.actions);
  const concert = view.mode === 'concert';

  useLayoutEffect(() => {
    const media = window.matchMedia(COMPACT);
    function resize() {
      const active = editor.current?.querySelector<HTMLElement>(':focus') ?? null;
      resizeFocus.current = active;
      setCompact(media.matches);
      const options = active?.closest('.score-options, .score-sources');
      setArranging(media.matches && !!options && !active?.matches('.score-play'));
    }
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  useLayoutEffect(() => {
    if (concert || preview) return;
    if (returning.current) {
      returning.current = false;
      postcard.current?.focus();
      return;
    }
    const previous = resizeFocus.current;
    resizeFocus.current = null;
    if (previous?.isConnected) {
      previous.scrollIntoView({ block: 'nearest' });
      return;
    }
    const panel = editor.current;
    if (!panel) return;
    const action = previous?.dataset.action;
    const replacement = action && panel.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    const target = arranging ? '.score-switch' : '.score-cell[tabindex="0"]';
    const button = replacement || panel.querySelector<HTMLButtonElement>(target);
    (button ?? panel.querySelector<HTMLButtonElement>('.score-back'))?.focus();
  }, [cursor, concert, preview, arranging, compact]);

  function move(position: ScoreCursor) {
    setArranging(false);
    setCursor(position);
  }

  if (!actions) return null;
  const { score: copy, guests, projects, npcs } = DICTIONARIES[locale];
  const send = (command: ScoreCommand) => void actions.scoreCommand(view, command);
  const { bpm, voice } = view.draft;
  const empty = view.sites.length === 0;
  const editable = !empty || view.hasFavorite;
  const silent = !voice && !view.parts.length && !view.draft.notes.some(Boolean);
  const mute = (
    <button type="button" data-action="mute" onClick={actions.toggleMute} aria-pressed={muted}>
      {muted ? guests.unmute : guests.mute} <kbd>N</kbd>
    </button>
  );

  const quartet = view.parts.length === NPC_IDS.length;
  if (concert) {
    const ending = quartet ? projects.finale : copy.coda;
    return (
      <section className="concert-strip glimmer-wood-frame" aria-label={copy.concert} data-testid="garden-concert">
        {mute}
        <div className="score-beats" aria-label={copy.grid}>
          {view.draft.notes.map((pitch, step) => (
            <i key={step} data-current={view.step === step} style={{ height: 4 + (pitch ?? 0) * 3 }} />
          ))}
        </div>
        {view.step === STEPS && quartet && (
          <div className="score-quartet">
            {NPC_IDS.map((id) => (
              <img key={id} src={NPCS[id].portraits.happy} alt={npcs.names[id]} width={32} height={32} />
            ))}
          </div>
        )}
        <strong>{view.step === STEPS ? ending : (view.step + 1) + '/16'}</strong>
        <button type="button" autoFocus onClick={() => send('stop')}>{copy.stop} <kbd>Esc</kbd></button>
      </section>
    );
  }

  let status = copy[view.source];
  if (view.saving) status = copy.saving;
  if (view.failed) status = copy.failed;
  const source = <strong role="status" data-source={view.source}>{status}</strong>;
  const sources = (
    <div className="score-toolbar score-sources">
      {!compact && source}
      <button type="button" data-action="reset" disabled={empty} onClick={() => send('reset')}>{copy.reset}</button>
      <button type="button" data-action="recall" disabled={!view.hasFavorite} onClick={() => send('recall')}>{copy.recall}</button>
    </div>
  );
  const play = (
    <button type="button" className="score-play" data-action="play" onClick={() => send(view.mode ? 'stop' : 'play')}>
      {view.mode ? copy.stop : copy.play}
    </button>
  );
  const saveName = (view.hasFavorite ? copy.replace : copy.save) + ' ' + slot.slice(-1);
  const shortSave = (view.hasFavorite ? copy.shortReplace : copy.shortSave) + ' ' + slot.slice(-1);
  const performance = quartet ? projects.finale : copy.concert;

  const cardButton = compose && !empty && (
    <button type="button" ref={postcard} className="score-postcard" data-action="card" data-testid="score-postcard"
      disabled={view.saving || silent} onClick={() => setPreview(compose())}>
      {postcardText[locale].compose}
    </button>
  );

  const editorPanel = (
    <section ref={editor} className="score-box glimmer-wood-frame" role="dialog" lang={locale}
      aria-label={copy.title} data-testid="score-box" data-compact={compact} data-editable={editable}>
      <header>
        <GardenIcon design="reed_harp" tint="honey" />
        <div className="score-heading">
          <h2>{compact ? copy.shortTitle : copy.title}</h2>
          {compact && editable && source}
        </div>
        {(!compact || !editable) && mute}
        <button type="button" className="score-back" onClick={() => actions.gardenCommand('score')}>
          {copy.back} <kbd>Esc</kbd>
        </button>
        {compact && editable && (
          <button type="button" className="score-switch" onClick={() => setArranging(!arranging)}>
            {arranging ? copy.notes : copy.arrange}
          </button>
        )}
      </header>
      {(!compact || !editable) && <p>{empty ? copy.empty : copy.hint}</p>}
      {editable && (
        <>
          {!compact && sources}
          <ScoreRoll view={view} cursor={cursor} compact={compact} arranging={arranging} move={move} send={send} />
          {(!compact || arranging) && (
            <div className="score-options">
              {compact && sources}
              {!compact && <p className="score-help">{copy.controls}</p>}
              <div className="score-voices" role="group" aria-label={copy.counterpoint}>
                <strong>{copy.counterpoint}</strong>
                <button type="button" aria-pressed={!voice} onClick={() => send({ voice: null })}>{copy.solo}</button>
                {view.voices.map((id) => (
                  <button type="button" key={id} aria-pressed={voice === id} onClick={() => send({ voice: id })}>
                    <GuestPortrait id={id} />{guests.species[id].name}
                  </button>
                ))}
                {!view.voices.length && <span>{copy.learn}</span>}
              </div>
              {view.musicians.length > 0 && (
                <div className="score-voices" role="group" aria-label={projects.band}>
                  <strong>{projects.band}</strong>
                  {view.musicians.map((id) => (
                    <button key={id} type="button" aria-pressed={view.parts.includes(id)} onClick={() => send({ part: id })}>
                      <img src={NPCS[id].portraits.happy} alt={npcs.names[id]} width={24} height={24} />
                      {projects[id].instrument}
                    </button>
                  ))}
                  {view.curtainCall && <p role="status">{projects.encore}</p>}
                </div>
              )}
              <div className="score-toolbar">
                {!compact && play}
                <button type="button" aria-pressed={view.loop} onClick={() => send('loop')}>↻ {copy.loop}</button>
                <div className="score-tempo">
                  <button type="button" aria-label={copy.slower} disabled={bpm <= MIN_BPM}
                    onClick={() => send({ bpm: Math.max(MIN_BPM, bpm - 6) })}>−</button>
                  <output>{bpm} BPM</output>
                  <button type="button" aria-label={copy.faster} disabled={bpm >= MAX_BPM}
                    onClick={() => send({ bpm: Math.min(MAX_BPM, bpm + 6) })}>+</button>
                </div>
              </div>
              {compact && <p className="score-help">{copy.controls} {copy.paging}</p>}
              {compact && <p>{empty ? copy.empty : copy.hint}</p>}
            </div>
          )}
          <footer>
            {compact && play}
            <button type="button" disabled={view.saving || view.source === 'favorite'} onClick={() => send('save')}
              aria-label={saveName}>
              {compact ? shortSave : saveName}
            </button>
            {!compact && cardButton}
            <button type="button" className="score-primary" disabled={empty} onClick={() => send('concert')}
              aria-label={compact ? copy.perform + ', ' + performance : performance}>
              ♫ {compact ? copy.perform : performance}
            </button>
            {compact && mute}
            {compact && cardButton}
          </footer>
          {compact && <p className="score-tip">{!empty && silent ? postcardText[locale].silent : copy.tip}</p>}
          {!compact && !empty && silent && <p>{postcardText[locale].silent}</p>}
        </>
      )}
    </section>
  );

  return (
    <>
      {editorPanel}
      {preview && <PostcardViewer card={preview.card} sourceAudio={preview.audio} onLeave={() => {
        returning.current = true;
        setPreview(null);
      }} />}
    </>
  );
}
