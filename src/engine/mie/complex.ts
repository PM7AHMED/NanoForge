/**
 * Minimal immutable complex number for the Mie code.
 * Convention (Bohren & Huffman): time dependence e^{-iωt}, so an absorbing
 * material has a positive imaginary part of n and ε.
 */
export class Complex {
  readonly re: number;
  readonly im: number;

  constructor(re: number, im = 0) {
    this.re = re;
    this.im = im;
  }

  static readonly ZERO = new Complex(0, 0);
  static readonly ONE = new Complex(1, 0);
  static readonly I = new Complex(0, 1);

  add(b: Complex): Complex {
    return new Complex(this.re + b.re, this.im + b.im);
  }

  sub(b: Complex): Complex {
    return new Complex(this.re - b.re, this.im - b.im);
  }

  mul(b: Complex): Complex {
    return new Complex(this.re * b.re - this.im * b.im, this.re * b.im + this.im * b.re);
  }

  /** Division by Smith's method, which avoids overflow for large components. */
  div(b: Complex): Complex {
    if (Math.abs(b.re) >= Math.abs(b.im)) {
      const r = b.im / b.re;
      const den = b.re + b.im * r;
      return new Complex((this.re + this.im * r) / den, (this.im - this.re * r) / den);
    }
    const r = b.re / b.im;
    const den = b.re * r + b.im;
    return new Complex((this.re * r + this.im) / den, (this.im * r - this.re) / den);
  }

  addReal(s: number): Complex {
    return new Complex(this.re + s, this.im);
  }

  scale(s: number): Complex {
    return new Complex(this.re * s, this.im * s);
  }

  neg(): Complex {
    return new Complex(-this.re, -this.im);
  }

  conj(): Complex {
    return new Complex(this.re, -this.im);
  }

  /** |z|² */
  abs2(): number {
    return this.re * this.re + this.im * this.im;
  }

  abs(): number {
    return Math.hypot(this.re, this.im);
  }

  /** Principal square root (non-negative real part; imaginary part takes the sign of im). */
  sqrt(): Complex {
    const r = this.abs();
    const re = Math.sqrt((r + this.re) / 2);
    const im = Math.sqrt(Math.max(0, (r - this.re) / 2));
    return new Complex(re, this.im < 0 ? -im : im);
  }

  /** s / z for a real s. */
  static realDiv(s: number, z: Complex): Complex {
    return new Complex(s, 0).div(z);
  }
}
