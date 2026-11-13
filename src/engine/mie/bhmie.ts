import { Complex } from './complex';

/**
 * Mie efficiencies of a homogeneous sphere.
 *
 * TypeScript port of BHMIE, Bohren & Huffman, "Absorption and Scattering of
 * Light by Small Particles" (Wiley, 1983), Appendix A, following B. T.
 * Draine's revision of the original Fortran. Angular scattering (S1, S2) is
 * not needed here and is omitted.
 *
 * @param x   size parameter 2π·r·n_medium / λ (dimensionless, > 0)
 * @param m   refractive index of the sphere relative to the medium
 */
export interface MieEfficiencies {
  qext: number;
  qsca: number;
  qabs: number;
  /** Number of terms summed. */
  nstop: number;
}

export function bhmie(x: number, m: Complex): MieEfficiencies {
  if (!(x > 0) || !Number.isFinite(x)) throw new RangeError(`size parameter must be > 0, got ${x}`);

  const y = m.scale(x);
  const xstop = x + 4 * Math.cbrt(x) + 2;
  const nstop = Math.round(xstop);
  const nmx = Math.round(Math.max(xstop, y.abs())) + 15;

  // Logarithmic derivative D_n(mx), by downward recurrence (stable for absorbing spheres).
  const d: Complex[] = new Array<Complex>(nmx + 1);
  d[nmx] = Complex.ZERO;
  for (let n = nmx; n >= 2; n--) {
    const enY = Complex.realDiv(n, y);
    d[n - 1] = enY.sub(Complex.ONE.div((d[n] as Complex).add(enY)));
  }

  // Riccati–Bessel functions by upward recurrence.
  let psi0 = Math.cos(x);
  let psi1 = Math.sin(x);
  let chi0 = -Math.sin(x);
  let chi1 = Math.cos(x);
  let xi1 = new Complex(psi1, -chi1);

  let qsca = 0;
  let qext = 0;

  for (let n = 1; n <= nstop; n++) {
    const twoN1 = 2 * n + 1;
    const psi = ((2 * n - 1) * psi1) / x - psi0;
    const chi = ((2 * n - 1) * chi1) / x - chi0;
    const xi = new Complex(psi, -chi);
    const dn = d[n] as Complex;
    const nOverX = n / x;

    // a_n = [(D_n/m + n/x)ψ_n − ψ_{n−1}] / [(D_n/m + n/x)ξ_n − ξ_{n−1}]
    const ta = dn.div(m).addReal(nOverX);
    const an = ta
      .scale(psi)
      .addReal(-psi1)
      .div(ta.mul(xi).sub(xi1));

    // b_n = [(m·D_n + n/x)ψ_n − ψ_{n−1}] / [(m·D_n + n/x)ξ_n − ξ_{n−1}]
    const tb = m.mul(dn).addReal(nOverX);
    const bn = tb
      .scale(psi)
      .addReal(-psi1)
      .div(tb.mul(xi).sub(xi1));

    qsca += twoN1 * (an.abs2() + bn.abs2());
    qext += twoN1 * (an.re + bn.re);

    psi0 = psi1;
    psi1 = psi;
    chi0 = chi1;
    chi1 = chi;
    xi1 = new Complex(psi1, -chi1);
  }

  const k = 2 / (x * x);
  qsca *= k;
  qext *= k;
  return { qext, qsca, qabs: qext - qsca, nstop };
}

/**
 * Quasi-static (Rayleigh) dipole approximation, valid for x ≪ 1 and |m|x ≪ 1.
 * Used only to validate bhmie.
 *   Qabs = 4x·Im[(m²−1)/(m²+2)]
 *   Qsca = (8/3)x⁴·|(m²−1)/(m²+2)|²
 */
export function dipoleEfficiencies(x: number, m: Complex): MieEfficiencies {
  const m2 = m.mul(m);
  const alpha = m2.addReal(-1).div(m2.addReal(2));
  const qabs = 4 * x * alpha.im;
  const qsca = (8 / 3) * x ** 4 * alpha.abs2();
  return { qext: qabs + qsca, qsca, qabs, nstop: 1 };
}
