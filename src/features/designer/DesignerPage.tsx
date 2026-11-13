import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PlaceholderPage } from '../../app/PlaceholderPage';
import { BidiText, GlassPanel, Ltr } from '../../components/ui';
import { EXPERIMENTS, isExperimentId } from '../../data/experiments';
import { METALS } from '../../data/metals';
import { useLabStore } from '../../store/labStore';

export function DesignerPage() {
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('exp');
  const experimentId = useLabStore((state) => state.experimentId);
  const setExperimentId = useLabStore((state) => state.setExperimentId);

  // The home page opens /designer?exp=<id>; keep the lab's current experiment in step.
  useEffect(() => {
    if (isExperimentId(requested)) setExperimentId(requested);
  }, [requested, setExperimentId]);

  const experiment = EXPERIMENTS[isExperimentId(requested) ? requested : experimentId];
  const metal = METALS[experiment.metal];

  return (
    <PlaceholderPage
      title="مصمّم التجربة"
      description="هنا تختار المعدن وتضبط التراكيز والحجوم ودرجة الحرارة قبل بدء التحضير."
    >
      <GlassPanel metal={metal.id} className="flex flex-col gap-1">
        <span className="text-xs text-ink-muted">التجربة المختارة</span>
        <p className="text-lg font-semibold">
          {metal.nameAr} <Ltr mono className="text-accent">{metal.symbol}</Ltr>
        </p>
        <p className="text-sm text-ink-muted">
          <BidiText>{experiment.methodAr}</BidiText>
        </p>
      </GlassPanel>
    </PlaceholderPage>
  );
}
