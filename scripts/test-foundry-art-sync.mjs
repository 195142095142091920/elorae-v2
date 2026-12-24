import assert from 'assert';
import { rewriteAssetString, applyRenamesToWorld } from '../foundry-module/elorae-art-sync/scripts/art-sync.mjs';

const renames = [
  { id: 1, old_key: 'Mano.webp', new_key: 'Mano, King of the Mount.webp' },
  { id: 2, old_key: 'Ghostly Wanderer - Mano.webp', new_key: 'Mano - Crimson Throne.webp' }
];

// 1. String rewrite tests (raw, URL-encoded, alternate .png extension)
assert.strictEqual(
  rewriteAssetString('worlds/elorae/art/Mano.webp', renames),
  'worlds/elorae/art/Mano, King of the Mount.webp'
);
assert.strictEqual(
  rewriteAssetString('worlds/elorae/art/Ghostly%20Wanderer%20-%20Mano.webp', renames),
  'worlds/elorae/art/Mano%20-%20Crimson%20Throne.webp'
);
assert.strictEqual(
  rewriteAssetString('worlds/elorae/art/Mano.png', renames),
  'worlds/elorae/art/Mano, King of the Mount.png'
);

// 2. Full mock Foundry v14 world document test
const log = [];
const mockGame = {
  actors: [
    {
      name: 'Mano',
      img: 'worlds/elorae/art/Mano.webp',
      prototypeToken: { texture: { src: 'worlds/elorae/art/Ghostly%20Wanderer%20-%20Mano.webp' } },
      async update(p) { log.push({ type: 'Actor', p }); }
    }
  ],
  scenes: [
    {
      name: 'Breach of Nathalor',
      background: { src: 'worlds/elorae/art/Mano.webp' },
      foreground: '',
      thumb: '',
      tokens: [{ id: 'tok1', texture: { src: 'worlds/elorae/art/Mano.webp' } }],
      tiles: [{ id: 'tile1', texture: { src: 'worlds/elorae/art/Ghostly Wanderer - Mano.webp' } }],
      async update(p) { log.push({ type: 'Scene', p }); },
      async updateEmbeddedDocuments(col, arr) { log.push({ type: `Scene.${col}`, arr }); }
    }
  ],
  journal: [
    {
      name: 'The Revival',
      pages: [
        { id: 'pg1', src: 'worlds/elorae/art/Mano.webp', text: { content: '<p><img src="worlds/elorae/art/Ghostly%20Wanderer%20-%20Mano.webp"></p>' } }
      ],
      async updateEmbeddedDocuments(col, arr) { log.push({ type: `Journal.${col}`, arr }); }
    }
  ],
  items: [{ name: 'Glaidrogh', img: 'worlds/elorae/art/Mano.webp', async update(p) { log.push({ type: 'Item', p }); } }],
  macros: [],
  tables: []
};

const res = await applyRenamesToWorld(mockGame, renames);
assert.strictEqual(res.updatedDocs, 6);
assert.strictEqual(log.length, 6);
console.log('PASS: elorae-art-sync verified across all 6 Foundry document types:', res.details);
