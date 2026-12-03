import { getItemDef } from '../content/items';
import { CHEST_COLOR_TAGS } from '../content/recipes';
import { useGameStore } from '../game/store';
import { t, translateKey } from '../i18n';
import { CHEST_CAPACITY, countQuickStackableItems } from '../sim/crafting';
import { ItemIcon } from './ItemIcon';

export function ConnectedChestModal() {
  const target = useGameStore((s) => s.chestModal);
  const chestPlaceableId = useGameStore((s) => s.chestPlaceableId);
  const chestInventory = useGameStore((s) => s.chestInventory);
  const chestColorTag = useGameStore((s) => s.chestColorTag);
  const playerInventory = useGameStore((s) => s.inventory);
  const locale = useGameStore((s) => s.locale);
  const actions = useGameStore((s) => s.actions);

  if (!target) {
    return null;
  }

  const isAutoCollector = chestPlaceableId === 'auto_collector';
  const titleKey = isAutoCollector ? 'craftables.auto_collector' : 'craftables.chest';
  const subtitleKey = isAutoCollector ? 'chest.autoCollectorSubtitle' : 'chest.subtitle';
  const quickStackableCount = !isAutoCollector
    ? countQuickStackableItems(playerInventory, chestInventory)
    : 0;

  return (
    <div
      className="glimmer-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glimmer-chest-title"
      data-testid="chest-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          actions?.closeChest();
        }
      }}
    >
      <div className="glimmer-wood-frame glimmer-chest-card">
        <header className="glimmer-pause-header">
          <div className="glimmer-shop-item-info">
            <span className="glimmer-ledger-icon-box">
              <ItemIcon itemId={chestPlaceableId} size={28} />
            </span>
            <div>
              <h2 id="glimmer-chest-title" className="glimmer-pause-title">
                {t(locale, titleKey)}
              </h2>
              <span className="glimmer-ledger-subtitle">{t(locale, subtitleKey)}</span>
            </div>
          </div>

          <div className="glimmer-chest-header-right">
            {!isAutoCollector && (
              <div className="glimmer-chest-colors" aria-label={t(locale, 'chest.colorTagLabel')}>
                {CHEST_COLOR_TAGS.map((color) => (
                  <button
                    key={color.id}
                    type="button"
                    className={`glimmer-color-swatch${chestColorTag === color.id ? ' is-selected' : ''}`}
                    style={{ backgroundColor: color.hex }}
                    title={translateKey(locale, color.nameKey)}
                    aria-label={translateKey(locale, color.nameKey)}
                    data-testid={`chest-color-${color.id}`}
                    onClick={() => actions?.setChestColor(color.id)}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              className="glimmer-secondary-btn glimmer-btn-compact"
              data-testid="chest-close"
              onClick={() => actions?.closeChest()}
            >
              {t(locale, 'bulletin.closeBtn')} (Esc)
            </button>
          </div>
        </header>

        <div className="glimmer-chest-panels">
          <section className="glimmer-chest-section">
            <h3 className="glimmer-section-heading">
              {t(locale, titleKey)} ({chestInventory.length}/{CHEST_CAPACITY})
            </h3>
            <div className="glimmer-chest-grid">
              {Array.from({ length: CHEST_CAPACITY }, (_, idx) => {
                const stack = chestInventory[idx] ?? null;
                const def = stack ? getItemDef(stack.itemId) : undefined;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!stack}
                    className="glimmer-inv-slot"
                    data-testid={`chest-slot-${idx}`}
                    title={def ? translateKey(locale, def.nameKey) : undefined}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      actions?.withdrawChestSlot(idx, e.shiftKey ? 1 : undefined);
                    }}
                  >
                    {stack && (
                      <>
                        <ItemIcon itemId={stack.itemId} size={26} quality={stack.quality} />
                        {stack.quality === 1 && <span className="glimmer-slot-star">★</span>}
                        {stack.count > 1 && <span className="glimmer-slot-count">{stack.count}</span>}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="glimmer-chest-section">
            <div className="glimmer-chest-section-head">
              <h3 className="glimmer-section-heading">{t(locale, 'journal.tabs.inventory')}</h3>
              {!isAutoCollector && (
                <button
                  type="button"
                  className="glimmer-secondary-btn glimmer-btn-compact glimmer-chest-quick-stack-btn"
                  data-testid="chest-quick-stack-btn"
                  disabled={chestInventory.length === 0 || quickStackableCount === 0}
                  title={t(locale, 'chest.quickStackHint')}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    actions?.quickStackChest();
                  }}
                >
                  <span>{t(locale, 'chest.quickStackBtn')}</span>
                  {quickStackableCount > 0 && (
                    <span className="glimmer-quick-stack-badge">({quickStackableCount})</span>
                  )}
                </button>
              )}
            </div>
            <div className="glimmer-inv-grid">
              {playerInventory.map((stack, idx) => {
                const def = stack ? getItemDef(stack.itemId) : undefined;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!stack}
                    className={`glimmer-inv-slot${idx < 9 ? ' is-hotbar' : ''}`}
                    data-testid={`chest-bag-slot-${idx}`}
                    title={def ? translateKey(locale, def.nameKey) : undefined}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      actions?.depositChestSlot(idx, e.shiftKey ? 1 : undefined);
                    }}
                  >
                    {stack && (
                      <>
                        <ItemIcon itemId={stack.itemId} size={26} quality={stack.quality} />
                        {stack.quality === 1 && <span className="glimmer-slot-star">★</span>}
                        {(stack.count > 1 || def?.stackable) && (
                          <span className="glimmer-slot-count">{stack.count}</span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
