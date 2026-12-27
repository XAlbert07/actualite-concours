import {describe, expect, it} from 'vitest';
import {loadPublication} from './publication';

describe('publication candidat', () => {
  it('repli null sans réseau ni cache (fichiers statiques ensuite)', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () => { throw new Error('hors ligne'); };
    try {
      await expect(loadPublication('admin_contenu')).resolves.toBeNull();
    } finally {
      globalThis.fetch = original;
    }
  });
});
