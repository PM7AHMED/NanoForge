import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, GlassPanel } from '../../components/ui';
import { EXPERIMENTS, isExperimentId, type ExperimentId } from '../../data/experiments';
import { computeStoichiometry } from '../../engine/analysis';
import { cx } from '../../lib/cx';
import { designToSimParams, type Design } from '../../store/design';
import { useLabStore } from '../../store/labStore';
import { CalcPanel } from './CalcPanel';
import { isoDate } from './format';
import { ParamsPanel } from './ParamsPanel';
import { PrintSheet } from './PrintSheet';
import { buildProtocol } from './protocol';
import { ProtocolView } from './ProtocolView';
import { SafetySheet } from './SafetySheet';
import { SavedDesignsPanel } from './SavedDesignsPanel';
import { useOutcomePreview } from './useOutcomePreview';
import { designBanners } from './warnings';

type Tab = 'protocol' | 'safety';
const TABS: { id: Tab; label: string }[] = [
  { id: 'protocol', label: 'البروتوكول' },
  { id: 'safety', label: 'ورقة السلامة' },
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
  const stoich = useMemo(() => computeStoichiometry(params, design.stockVolumeL), [params, design.stockVolumeL]);
  const outcome = useOutcomePreview(params);
  // A result for another experiment (just switched) is not shown.
  const preview = outcome.preview?.experimentId === experimentId ? outcome.preview : null;
  const banners = useMemo(() => designBanners(stoich, preview), [stoich, preview]);
  const steps = useMemo(() => buildProtocol(design, stoich, preview), [design, stoich, preview]);

  const [tab, setTab] = useState<Tab>('protocol');
  const [studentName, setStudentName] = useState('');
  const tabsId = useId();
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ protocol: null, safety: null });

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
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next: Tab = tab === 'protocol' ? 'safety' : 'protocol';
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <>
      <div data-metal={experiment.metal} className="flex flex-col gap-6 print:hidden">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold sm:text-3xl">مصمّم التجربة</h1>
            <p className="text-ink-muted">اختر التجربة واضبط الكميات والظروف، وتابع الحسابات والنتيجة المتوقعة مباشرة.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`${tabsId}-student`}>
              اسم الطالب للنسخة المطبوعة
            </label>
            <input
              id={`${tabsId}-student`}
              value={studentName}
              maxLength={80}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="اسم الطالب (للطباعة)"
              className="min-h-11 w-48 rounded-control border border-line bg-bg-raised px-3 text-sm text-ink placeholder:text-ink-faint focus:border-accent/60 focus:outline-none"
            />
            <Button onClick={() => window.print()}>طباعة</Button>
            <Button variant="ghost" onClick={() => resetDesign(experimentId)}>
              استعادة القيم الافتراضية
            </Button>
            <Button variant="primary" onClick={startReactor}>
              ابدأ في المفاعل
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-[19rem_minmax(0,1fr)_19rem]">
          <div className="order-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:rounded-panel">
            <ParamsPanel
              experiment={experiment}
              design={design}
              onChange={setDesign}
              onSelectExperiment={selectExperiment}
              footer={<SavedDesignsPanel design={design} onLoad={loadDesign} />}
            />
          </div>

          <GlassPanel
            as="section"
            aria-label="البروتوكول وورقة السلامة"
            className="order-3 flex flex-col gap-5 md:col-span-2 xl:order-2 xl:col-span-1"
          >
            <div role="tablist" aria-label="البروتوكول وورقة السلامة" className="flex gap-1 border-b border-line">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[t.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${tabsId}-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls={`${tabsId}-${t.id}-panel`}
                  tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  onKeyDown={onTabKey}
                  className={cx(
                    '-mb-px min-h-11 border-b-2 px-4 text-base transition-colors',
                    tab === t.id
                      ? 'border-accent font-semibold text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div role="tabpanel" id={`${tabsId}-${tab}-panel`} aria-labelledby={`${tabsId}-${tab}`}>
              {tab === 'protocol' ? (
                <ProtocolView steps={steps} pending={outcome.pending} />
              ) : (
                <SafetySheet experiment={experiment} />
              )}
            </div>
          </GlassPanel>

          <div className="order-2 xl:sticky xl:top-20 xl:order-3 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:rounded-panel">
            <CalcPanel
              experiment={experiment}
              stoich={stoich}
              stockVolumeL={design.stockVolumeL}
              onStockVolumeChange={(stockVolumeL) => setDesign({ ...design, stockVolumeL })}
              preview={preview}
              pending={outcome.pending}
              error={outcome.error}
              banners={banners}
            />
          </div>
        </div>
      </div>

      <PrintSheet
        experiment={experiment}
        design={design}
        stoich={stoich}
        steps={steps}
        studentName={studentName.trim()}
        date={isoDate(new Date())}
      />
    </>
  );
}
