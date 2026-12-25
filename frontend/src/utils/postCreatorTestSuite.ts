import assert from 'node:assert/strict';
import {
  POST_FILTER_PRESETS,
  POST_STICKERS,
  createDefaultEditState,
  composeCombinedCssFilter,
  getTargetAspectRatio,
  isEditModified,
} from './postMediaEditor';

function runPostCreatorUnitTests() {
  // 1. Verify required GoReflexa filter presets exist
  const ids = POST_FILTER_PRESETS.map((f) => f.id);
  for (const required of ['original', 'warm', 'cinematic', 'vivid', 'bw'] as const) {
    assert.ok(ids.includes(required), `Missing filter preset: ${required}`);
  }
  assert.ok(POST_STICKERS.length >= 6);

  // 2. Default state is unmodified and filter is 'none'
  const def = createDefaultEditState(12.5);
  assert.equal(def.durationSec, 12.5);
  assert.equal(def.trimStartSec, 0);
  assert.equal(def.trimEndSec, 12.5);
  assert.equal(composeCombinedCssFilter(def), 'none');
  assert.equal(isEditModified(def), false);

  // 3. Filter + Adjust sliders compose real CSS filter strings
  const warmBright = {
    ...def,
    filterId: 'warm' as const,
    brightness: 115,
    contrast: 108,
    saturation: 120,
  };
  const css = composeCombinedCssFilter(warmBright);
  assert.ok(css.includes('sepia('));
  assert.ok(css.includes('brightness(1.15)'));
  assert.ok(css.includes('contrast(1.08)'));
  assert.ok(css.includes('saturate(1.20)'));
  assert.equal(isEditModified(warmBright), true);

  // 4. Aspect ratio calculations
  assert.equal(getTargetAspectRatio('1:1', 1600, 900), 1);
  assert.ok(Math.abs(getTargetAspectRatio('4:5', 1000, 1000) - 0.8) < 0.001);
  assert.ok(Math.abs(getTargetAspectRatio('16:9', 1000, 1000) - 16 / 9) < 0.001);
  assert.ok(Math.abs(getTargetAspectRatio('original', 1200, 800) - 1.5) < 0.001);

  // 5. Text / Sticker / Zoom / Crop marks item as edited for real Canvas baking
  assert.equal(isEditModified({ ...def, overlayText: 'Morning run' }), true);
  assert.equal(isEditModified({ ...def, sticker: '🔥' }), true);
  assert.equal(isEditModified({ ...def, zoom: 1.4 }), true);

  console.log('ALL POST CREATOR UNIT TESTS PASSED (5/5)');
}

runPostCreatorUnitTests();
