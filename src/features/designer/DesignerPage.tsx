import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui';
import { EXPERIMENTS, isExperimentId, type ExperimentId } from '../../data/experiments';
import type { ReagentId } from '../../data/reagents';
import { computeStoichiometry } from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { designToSimParams, type Design } from '../../store/design';
import { useLabStore } from '../../store/labStore';
import { DesignsMenu } from './DesignsMenu';
import { isoDate } from './format';
import { OutcomePanel } from './OutcomePanel';
import { ExperimentSwitch, ParamsSidebar } from './ParamsSidebar';
import { PrintDialog } from './PrintDialog';
import { PrintSheet } from './PrintSheet';
import { buildProtocol } from './protocol';
import { ProtocolView } from './ProtocolView';
import { QuantitiesTab } from './QuantitiesTab';
import { SafetySheet } from './SafetySheet';
import { useOutcomePreview } from './useOutcomePreview';
import { designBanners } from './warnings';

type Tab = 'quantities' | 'protocol' | 'safety';
const TABS: { id: Tab; label: string }[] = [
  { id: 'quantities', label: 'الكميات' },
  { id: 'protocol', label: 'البروتوكول' },
  { id: 'safety', label: 'السلامة' },
];

/** Phone layout (< 768 px): one view at a time. */
type MobileView = 'params' | 'outcome' | 'protocol';
const MOBILE_VIEWS: { id: MobileView; label: string }[] = [
  { id: 'params', label: 'المتغيرات' },
  { id: 'outcome', label: 'النتيجة' },
  { id: 'protocol', label: 'البروتوكول' },
];

export function DesignerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const requested = searchParams.get('exp');
  const storeExperimentId = useLabStore((s) => s.experimentId);
  const setExperimentId = useLabStore((s) => s.setExperimentId);
  const experimentId: ExperimentId = isExperimentId(requested) ? requested : storeExperimentId;
  const design = useLabStore((s) => s.designs[experimentId]);
  const setDesign = useLabStore((s) => s.setDesign);
  const resetDesign = useLabStore((s) => s.resetDesign);
  const setRunParams = useLabStore((s) => s.setRunParams);

  // The home page opens /designer?exp=<id>; keep the lab's current experiment in step.
  useEffect(() => {
    if (isExperimentId(requested)) setExperimentId(requested);
  }, [requested, setExperimentId]);

  const experiment = EXPERIMENTS[experimentId];
  const params = useMemo(() => designToSimParams(design), [design]);
  const stoich = useMemo(() => computeStoichiometry(params, design.stockVolumes), [params, design.stockVolumes]);
  const outcome = useOutcomePreview(params);
  // A result for another experiment (just switched) is not shown.
  const preview = outcome.preview?.experimentId === experimentId ? outcome.preview : null;
  const banners = useMemo(() => designBanners(stoich, preview), [stoich, preview]);
  const steps = useMemo(() => buildProtocol(design, stoich, preview), [design, stoich, preview]);

  // Tall laptop screens show the quantities as their own block above the tabs.
  const tall = useMediaQuery('(min-width: 1280px) and (min-height: 950px)');
  const tabs = tall ? TABS.filter((t) => t.id !== 'quantities') : TABS;
  const [chosenTab, setTab] = useState<Tab>('quantities');
  const tab: Tab = tall && chosenTab === 'quantities' ? 'protocol' : chosenTab;
  const onStockVolumeChange = (id: ReagentId, litres: number | null) => {
    const stockVolumes = { ...design.stockVolumes };
    if (litres === null) delete stockVolumes[id];
    else stockVolumes[id] = litres;
    setDesign({ ...design, stockVolumes });
  };
  const [view, setView] = useState<MobileView>('params');
  const [studentName, setStudentName] = useState('');
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const selectExperiment = (id: ExperimentId) => {
    setSearchParams({ exp: id }, { replace: true });
    setExperimentId(id);
  };
  const loadDesign = (d: Design) => {
    setDesign(d);
    if (d.experimentId !== experimentId) selectExperiment(d.experimentId);
  };
  const startReactor = () => {
    setRunParams(params);
    setExperimentId(experimentId);
    navigate('/reactor');
  };
  // Tabs read right to left: ArrowLeft moves to the next tab.
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const i = tabs.findIndex((t) => t.id === tab);
    let next: number;
    if (event.key === 'ArrowLeft') next = (i + 1) % tabs.length;
    else if (event.key === 'ArrowRight') next = (i - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    const id = (tabs[next] as (typeof tabs)[number]).id;
    setTab(id);
    tabRefs.current[id]?.focus();
  };

  return (
    <>
      <div data-metal={experiment.metal} className="flex min-h-0 flex-1 flex-col gap-3 print:hidden">
        {/* Action bar */}
        <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
          <h1 className="text-xl font-semibold md:text-title">مصمّم التجربة</h1>
          <ExperimentSwitch current={experimentId} onSelect={selectExperiment} />
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <DesignsMenu design={design} onLoad={loadDesign} />
            <Button size="sm" variant="ghost" onClick={() => resetDesign(experimentId)}>
              استعادة القيم الافتراضية
            </Button>
            <PrintDialog studentName={studentName} onStudentName={setStudentName} />
            <Button size="sm" variant="primary" onClick={startReactor}>
              ابدأ في المفاعل
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 gap-4">
          <ParamsSidebar
            experiment={experiment}
            design={design}
            onChange={setDesign}
            className={cx(
              'w-full md:max-h-full md:w-[300px] md:shrink-0 md:self-start xl:w-[340px]',
              view === 'params' ? 'flex' : 'max-md:hidden',
            )}
          />

          <div className={cx('min-h-0 min-w-0 flex-1 flex-col gap-3', view === 'params' ? 'hidden md:flex' : 'flex')}>
            <OutcomePanel
              preview={preview}
              pending={outcome.pending}
              error={outcome.error}
              banners={banners}
              className={cx('shrink-0', view === 'outcome' ? 'max-md:nf-scroll max-md:min-h-0 max-md:flex-1' : 'max-md:hidden')}
            />

            {tall ? (
              <section
                aria-labelledby={`${baseId}-qty`}
                className="flex shrink-0 flex-col gap-3 rounded-panel border border-line bg-glass px-5 py-4 shadow-panel"
              >
                <h2 id={`${baseId}-qty`} className="text-base font-semibold">
                  الكميات
                </h2>
                <QuantitiesTab
                  experiment={experiment}
                  design={design}
                  stoich={stoich}
                  onStockVolumeChange={onStockVolumeChange}
                />
              </section>
            ) : null}

            <section
              aria-label="الكميات والبروتوكول والسلامة"
              className={cx(
                // Fits its content, capped by the space left (fills it on tall screens); scrolls inside when longer.
                'min-h-0 flex-col rounded-panel border border-line bg-glass shadow-panel max-md:flex-1',
                tall && 'flex-1',
                view === 'protocol' ? 'flex' : 'hidden md:flex',
              )}
            >
              <div role="tablist" aria-label="تفاصيل التجربة" className="flex shrink-0 gap-1 border-b border-line px-3">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[t.id] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${baseId}-${t.id}`}
                    aria-selected={tab === t.id}
                    aria-controls={`${baseId}-panel`}
                    tabIndex={tab === t.id ? 0 : -1}
                    onClick={() => setTab(t.id)}
                    onKeyDown={onTabKey}
                    className={cx(
                      '-mb-px min-h-11 border-b-2 px-3 text-sm transition-colors md:text-base',
                      tab === t.id ? 'border-accent font-semibold text-ink' : 'border-transparent text-ink-muted hover:text-ink',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id={`${baseId}-panel`}
                aria-labelledby={`${baseId}-${tab}`}
                className="nf-scroll min-h-0 flex-1 px-2 py-4 sm:px-4 md:px-5"
              >
                {tab === 'quantities' ? (
                  <QuantitiesTab
                    experiment={experiment}
                    design={design}
                    stoich={stoich}
                    onStockVolumeChange={onStockVolumeChange}
                  />
                ) : tab === 'protocol' ? (
                  <ProtocolView steps={steps} pending={outcome.pending} />
                ) : (
                  <SafetySheet experiment={experiment} />
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Phone: one view at a time */}
        <nav aria-label="عرض الصفحة" className="shrink-0 pb-3 md:hidden">
          <div role="radiogroup" className="grid grid-cols-3 rounded-control bg-glass p-1">
            {MOBILE_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={view === v.id}
                onClick={() => setView(v.id)}
                className={cx(
                  'min-h-11 rounded-[8px] text-sm transition-colors',
                  view === v.id ? 'bg-accent/15 font-semibold text-ink' : 'text-ink-muted',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </nav>
      </div>

      <PrintSheet
        experiment={experiment}
        design={design}
        stoich={stoich}
        preview={preview}
        steps={steps}
        studentName={studentName.trim()}
        date={isoDate(new Date())}
      />
    </>
  );
}
