import { describe, expect, it } from 'vitest';
import { CIE_1931_2DEG, CIE_D65 } from '../../../data/color';
import { WAVELENGTHS_NM } from '../../mie/grid';
import { encodeSrgb, rgbToHsl, spectrumToSRGB, whitePointXyz, xyzToLab } from '../srgb';

const flat = (a: number) => new Float64Array(WAVELENGTHS_NM.length).fill(a);

describe('CIE tables', () => {
  it('cover 380–780 nm at 1 nm and carry their checksums and DOIs', () => {
    for (const t of [CIE_1931_2DEG.value, CIE_D65.value]) {
      expect(t.wlMin).toBe(380);
      expect(t.wlMax).toBe(780);
      expect(t.data.length).toBe(401);
      expect(t.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(t.doi).toMatch(/^10\.25039\/CIE\.DS\./);
    }
  });

  it('hold the published values at 560 nm (ȳ = 0.995, S_D65 = 100)', () => {
    expect(CIE_1931_2DEG.value.data[180]![1]).toBeCloseTo(0.995, 6);
    expect(CIE_D65.value.data[180]![0]).toBeCloseTo(100, 6);
  });
});

describe('spectrumToSRGB', () => {
  it('D65 white point: X ≈ 0.9505, Y = 1, Z ≈ 1.089', () => {
    const [x, y, z] = whitePointXyz();
    expect(y).toBeCloseTo(1, 12);
    expect(x).toBeCloseTo(0.9505, 3);
    expect(z).toBeCloseTo(1.089, 2);
  });

  it('A = 0 gives white', () => {
    const c = spectrumToSRGB(flat(0), 1);
    for (const ch of c.rgb) expect(ch).toBeGreaterThan(0.995);
    expect(c.hex).toBe('#ffffff');
    expect(c.lab.L).toBeCloseTo(100, 6);
    expect(c.lab.C).toBeLessThan(1e-6);
  });

  it('a flat absorbance gives a neutral grey whose Y is the transmittance', () => {
    const c = spectrumToSRGB(flat(0.5), 1);
    expect(c.xyz[1]).toBeCloseTo(10 ** -0.5, 9);
    expect(c.lab.C).toBeLessThan(1e-6);
    expect(Math.max(...c.rgb) - Math.min(...c.rgb)).toBeLessThan(0.01);
  });

  it('path length multiplies the absorbance', () => {
    const a = spectrumToSRGB(flat(0.2), 3);
    const b = spectrumToSRGB(flat(0.6), 1);
    expect(a.xyz[1]).toBeCloseTo(b.xyz[1], 12);
  });

  it('a strong absorber gives black', () => {
    expect(spectrumToSRGB(flat(10), 1).hex).toBe('#000000');
  });

  it('absorbing blue (400–480 nm) looks yellow; absorbing green (500–560 nm) looks magenta-red', () => {
    const band = (lo: number, hi: number) =>
      Float64Array.from(WAVELENGTHS_NM, (wl) => (wl >= lo && wl <= hi ? 2 : 0));
    const yellow = spectrumToSRGB(band(400, 480), 1);
    // CIELAB hue ranges converted from HSL 40°–70° and 290°–15° (boundary colours at S = 100 %, L = 50 %).
    expect(yellow.lab.h).toBeGreaterThan(75);
    expect(yellow.lab.h).toBeLessThan(113);
    const red = spectrumToSRGB(band(500, 560), 1);
    expect(red.lab.h > 322 || red.lab.h < 45).toBe(true);
  });

  it('rejects arrays that are not on the 200–900 nm grid', () => {
    expect(() => spectrumToSRGB(new Float64Array(10), 1)).toThrow(RangeError);
  });
});

describe('helpers', () => {
  it('sRGB encoding is continuous at the linear threshold and maps 1 to 1', () => {
    expect(encodeSrgb(0.0031308)).toBeCloseTo(0.04045, 4);
    expect(encodeSrgb(1)).toBeCloseTo(1, 12);
    expect(encodeSrgb(-0.2)).toBe(0);
  });

  it('HSL of primaries', () => {
    expect(rgbToHsl([1, 0, 0]).h).toBe(0);
    expect(rgbToHsl([0, 1, 0]).h).toBeCloseTo(120, 9);
    expect(rgbToHsl([0, 0, 1]).h).toBeCloseTo(240, 9);
  });

  it('CIELAB of the white point is L* = 100, a* = b* = 0', () => {
    const lab = xyzToLab(whitePointXyz());
    expect(lab.L).toBeCloseTo(100, 9);
    expect(lab.a).toBeCloseTo(0, 9);
    expect(lab.b).toBeCloseTo(0, 9);
  });
});
