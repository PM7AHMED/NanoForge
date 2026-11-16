import { useEffect, useState } from 'react';
import { Ltr } from '../../components/ui';
import { cx } from '../../lib/cx';
import { formatNumber } from '../../lib/units';
import { UVVIS } from '../../data/uvvis';

interface InstrumentProps {
  /** Colour of the sample in the cuvette. */
  hex: string | null;
  /** Changes whenever a new measurement starts; the cuvette slides in again. */
  measureKey: string;
  busy: boolean;
  range: { min: number; max: number };
  className?: string;
}

const DROP_PX = 56;

/**
 * 2D spectrophotometer: a 1 cm cuvette filled with the sample's colour drops
 * into the sample compartment, and the beam passes through it.
 */
export function Instrument({ hex, measureKey, busy, range, className }: InstrumentProps) {
  const [inside, setInside] = useState(false);
  useEffect(() => {
    setInside(false);
    const id = window.requestAnimationFrame(() => window.requestAnimationFrame(() => setInside(true)));
    return () => window.cancelAnimationFrame(id);
  }, [measureKey]);
  const measuring = busy || !inside;
  const fill = hex ?? 'transparent';

  return (
    <figure className={cx('flex flex-col gap-1', className)}>
      <svg viewBox="0 28 300 98" className="w-full" role="img" aria-label={`مقياس الطيف وفيه خلية بلون العيّنة ${hex ?? ''}`}>
        <defs>
          <linearGradient id="nf-uv-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a3550" />
            <stop offset="1" stopColor="#18203a" />
          </linearGradient>
          <linearGradient id="nf-uv-beam" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#b9a6ff" />
            <stop offset="0.5" stopColor="#7ad3ff" />
            <stop offset="1" stopColor="#ffd27a" />
          </linearGradient>
          <clipPath id="nf-uv-compartment">
            <rect x="196" y="30" width="48" height="94" />
          </clipPath>
        </defs>

        {/* Sample compartment interior */}
        <rect x="200" y="50" width="40" height="66" rx="3" fill="#0a0f1c" />
        {/* Beam (source on the left, detector on the right) */}
        <rect
          x="30"
          y="85"
          width="248"
          height="3"
          rx="1.5"
          fill="url(#nf-uv-beam)"
          opacity={inside ? 0.9 : 0.25}
          className="transition-opacity duration-500"
        />

        {/* Cuvette */}
        <g clipPath="url(#nf-uv-compartment)">
          <g
            style={{
              transform: `translateY(${inside ? DROP_PX : 0}px)`,
              transition: 'transform 700ms cubic-bezier(.4,0,.2,1)',
            }}
            className="motion-reduce:!transition-none"
          >
            <rect x="209" y="0" width="22" height="58" rx="2" fill="rgb(255 255 255 / 0.07)" stroke="rgb(232 238 247 / 0.55)" strokeWidth="1.2" />
            <rect x="210.5" y="14" width="19" height="42.5" rx="1" fill={fill} />
            <rect x="207" y="-2" width="26" height="5" rx="1.5" fill="#3b4766" />
          </g>
        </g>

        {/* Body, with a window at the beam height so the sample shows through */}
        <path
          fillRule="evenodd"
          d="M14 48h272a8 8 0 0 1 8 8v58a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V56a8 8 0 0 1 8-8Z M200 48h40v28h-40Z M200 78h40v18h-40Z"
          fill="url(#nf-uv-body)"
          stroke="rgb(255 255 255 / 0.12)"
        />
        <rect x="200" y="78" width="40" height="18" fill="none" stroke="rgb(255 255 255 / 0.2)" />
        {/* Display */}
        <rect x="22" y="58" width="96" height="30" rx="4" fill="#0b1626" stroke="rgb(122 184 255 / 0.35)" />
        <text x="70" y="77" textAnchor="middle" fontSize="11" className="nf-num" fill="#7ab8ff" direction="ltr">
          {`${formatNumber(range.min, 0)}–${formatNumber(range.max, 0)} nm`}
        </text>
        {/* Source and detector */}
        <circle cx="30" cy="86.5" r="5" fill="#ffe7a8" opacity={inside ? 1 : 0.4} />
        <rect x="270" y="79" width="10" height="15" rx="2" fill="#4a5674" />
        {/* Status light */}
        <circle cx="134" cy="66" r="3.5" fill={measuring ? '#f0b44a' : '#5ec99a'} />
        <rect x="22" y="98" width="60" height="6" rx="3" fill="rgb(255 255 255 / 0.08)" />
        <rect x="22" y="108" width="40" height="6" rx="3" fill="rgb(255 255 255 / 0.06)" />
      </svg>
      <figcaption className="flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span aria-live="polite">{measuring ? 'جارٍ القياس…' : 'تمّ القياس'}</span>
        <span>
          خلية كوارتز، مسار <Ltr mono>{formatNumber(UVVIS.pathLength.value, 0)} cm</Ltr>
        </span>
      </figcaption>
    </figure>
  );
}
