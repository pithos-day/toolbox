import { describe, expect, it } from 'vitest';
import { isRedistributableLicense, type LicensedPackage } from '../scripts/notices.ts';

describe('isRedistributableLicense', () => {
  it('MIT などの許可ライセンスを通す', () => {
    expect(isRedistributableLicense('MIT')).toBe(true);
    expect(isRedistributableLicense('(MIT OR Apache-2.0)')).toBe(true);
  });

  it('allowlist 外のライセンスは通さない', () => {
    expect(isRedistributableLicense('GPL-3.0')).toBe(false);
  });
});

it('LicensedPackage の型を参照できる', () => {
  const pkg: LicensedPackage = { name: 'x', versions: ['1.0.0'], paths: [], license: 'MIT' };
  expect(pkg.license).toBe('MIT');
});
