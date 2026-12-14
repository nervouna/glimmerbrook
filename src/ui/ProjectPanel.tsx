import { useState } from 'react';
import { getItemDef } from '../content/items';
import { projectBlocks } from '../content/projectBlocks';
import { PROJECTS, type Plan } from '../content/projects';
import { useGameStore, type DialogueSnapshot } from '../game/store';
import { DICTIONARIES, translateKey, type Locale } from '../i18n';
import { getNpcHearts } from '../sim/npc';
import { acceptsItem, builtPlan, meetsProjectRequirements, type Contribution, type Project } from '../sim/projects';
import type { ItemStack, NpcId } from '../sim/state';
import { ItemIcon } from './ItemIcon';
import './projects.css';

function Miniature({ id, plan }: { id: NpcId; plan: Plan }) {
  const season = useGameStore((s) => s.season);
  const blocks = projectBlocks(id, plan, season);
  blocks.sort((a, b) => a[2] + a[5] - b[2] - b[5]);
  return (
    <svg width="36" height="60" viewBox="-1 0 18 30" shapeRendering="crispEdges" aria-hidden="true">
      {blocks.map(([x, y, , w, h, , color], i) => (
        <rect key={i} x={x} y={37 - y - h} width={w} height={h} fill={color} />
      ))}
    </svg>
  );
}

interface NoteProps {
  id: NpcId;
  locale: Locale;
  hearts: number;
}

export function ProjectNote({ id, locale, hearts }: NoteProps) {
  const project = useGameStore((s) => s.projects[id]);
  const learned = useGameStore((s) => s.learnedCalls);
  const copy = DICTIONARIES[locale].projects;
  const story = copy[id];
  const def = PROJECTS[id];
  let detail = copy.chat;
  if (!project && !meetsProjectRequirements(id, hearts, learned)) {
    detail = '♥ ' + hearts + '/' + def.hearts;
    if (def.calls) detail += '  ' + copy.calls + ' ' + learned + '/' + def.calls;
  } else if (builtPlan(project)) {
    detail = copy.built + ' ♫ ' + story.instrument + ' (' + copy.controls + ')';
  } else if (project?.given === def.need) {
    detail = copy.ready;
  } else if (project) {
    detail = story.need;
  }
  return (
    <div className="project-note" data-testid={`journal-project-${id}`}>
      <Miniature id={id} plan={project?.plan ?? 'a'} />
      <div>
        <strong>{project ? story[project.plan].name : story.title}</strong> {project?.given ?? 0}/{def.need}
        <div>{story.site}</div>
        <span>{detail}</span>
      </div>
    </div>
  );
}

function StackLabel({ stack, locale }: { stack: ItemStack; locale: Locale }) {
  const copy = DICTIONARIES[locale].projects;
  const label = translateKey(locale, getItemDef(stack.itemId)!.nameKey);
  return (
    <>
      <ItemIcon itemId={stack.itemId} quality={stack.quality} size={20} />
      {stack.quality ? copy.star : copy.plain} {label} × {stack.count}
    </>
  );
}

interface PanelProps {
  view: DialogueSnapshot;
  locale: Locale;
}

function Delivery({ view, locale, project }: PanelProps & { project: Project }) {
  const inventory = useGameStore((s) => s.inventory);
  const actions = useGameStore((s) => s.actions);
  const [offer, setOffer] = useState<Contribution | null>(null);
  const id = view.npcId;
  const copy = DICTIONARIES[locale].projects;
  const remaining = PROJECTS[id].need - project.given;
  const stack = offer && inventory[offer.slot];
  if (offer && offer.project === project && stack && stack.itemId === offer.itemId &&
      stack.quality === offer.quality && stack.count >= offer.count) {
    return (
      <div className="glimmer-dialogue-actions">
        <button type="button" className="glimmer-secondary-btn glimmer-btn-xs" aria-label={copy.fewer}
          disabled={offer.count <= 1} onClick={() => setOffer({ ...offer, count: offer.count - 1 })}>−</button>
        <button type="button" className="glimmer-secondary-btn glimmer-btn-xs" aria-label={copy.more}
          disabled={offer.count >= Math.min(stack.count, remaining)}
          onClick={() => setOffer({ ...offer, count: offer.count + 1 })}>+</button>
        <button type="button" className="glimmer-primary-btn glimmer-btn-compact glimmer-dialogue-gift-btn"
          data-testid="project-confirm" onClick={() => actions?.projectCommand(view, offer)}>
          {copy.confirm} <StackLabel stack={offer} locale={locale} />
        </button>
        <button type="button" className="glimmer-secondary-btn glimmer-btn-xs" onClick={() => setOffer(null)}>
          {copy.cancel}
        </button>
      </div>
    );
  }
  const options = inventory.map((item, slot) => {
    if (!item || !acceptsItem(id, item.itemId)) return null;
    return (
      <button key={slot} type="button" className="glimmer-secondary-btn glimmer-btn-xs glimmer-dialogue-gift-btn"
        onClick={() => setOffer({ ...item, slot, project, count: 1 })}>
        <StackLabel stack={item} locale={locale} />
      </button>
    );
  });
  return <div className="glimmer-dialogue-actions">{options.some(Boolean) ? options : copy.none}</div>;
}

export function ProjectPanel({ view, locale }: PanelProps) {
  const id = view.npcId;
  const project = useGameStore((s) => s.projects[id]);
  const learned = useGameStore((s) => s.learnedCalls);
  const actions = useGameStore((s) => s.actions);
  const def = PROJECTS[id];
  const copy = DICTIONARIES[locale].projects;
  const story = copy[id];
  const built = builtPlan(project);
  if (!project && !meetsProjectRequirements(id, getNpcHearts(view.friendshipPoints), learned)) return null;
  if (!view.projectOpen) {
    return (
      <button type="button" className="glimmer-secondary-btn glimmer-btn-compact" data-testid="project-open"
        onClick={() => actions?.projectCommand(view, 'open')}>
        ♫ {built ? copy.replay : copy.invite + ' ' + story.title}
      </button>
    );
  }
  const funded = project?.given === def.need;
  let status = story.need;
  if (built) status = '♫ ' + story.instrument;
  else if (funded) status = copy.ready;
  return (
    <section className="project-sheet" aria-label={story.title} data-testid="project-sheet">
      <div className="glimmer-dialogue-actions">
        <strong>{story.site}</strong>
        <span>{status}</span>
        <strong>{project?.given ?? 0}/{def.need}</strong>
      </div>
      <span>{built ? copy.remodel : copy.choose}</span>
      <div className="project-plans">
        {(['a', 'b'] as const).map((plan) => (
          <button type="button" key={plan} className="glimmer-secondary-btn glimmer-btn-xs project-note"
            disabled={project?.plan === plan} aria-pressed={project?.plan === plan}
            onClick={() => actions?.projectCommand(view, { plan })}>
            <Miniature id={id} plan={plan} />
            <span><strong>{story[plan].name}</strong><br />{story[plan].choice}</span>
          </button>
        ))}
      </div>
      {project && !funded && (
        <>
          <span>{copy.pick}</span>
          <Delivery key={project.plan + project.given} view={view} project={project} locale={locale} />
        </>
      )}
    </section>
  );
}
