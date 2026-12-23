import { openSource, readSource } from './read.mjs';
import { ERROR_CODES, check, preparePreview } from './model.mjs';
import { binarySTL, binaryGLB } from './export.mjs';

let source,
  model,
  busy = false;
const send = (type, detail, transfer = []) =>
  self.postMessage({ type, detail }, transfer);
self.onmessage = async ({ data }) => {
  if (busy) return;
  busy = true;
  try {
    if (data.type === 'save') {
      check(model, 'empty');
      send('progress', { stage: 'export' });
      const blob =
        data.format === 'stl'
          ? binarySTL(model, data.unit)
          : await binaryGLB(model, data.unit);
      send('saved', { blob, format: data.format });
      return;
    }
    if (data.type === 'open') {
      model = null;
      source = null;
      send('progress', { stage: 'read' });
      source = await openSource(data.file);
      if (source.choices?.length > 1) {
        send('choice', { choices: source.choices });
        return;
      }
    }
    check(source);
    model = null;
    send('progress', { stage: 'parse' });
    model = await readSource(source, data.choice);
    const name = source.name || data.choice || source.choices[0];
    if (!(source.choices?.length > 1)) source = null;
    send('progress', { stage: 'preview' });
    const preview = preparePreview(model.preview(data.limit));
    const transfers = preview.chunks.flatMap((c) =>
      ['p', 'n', 'c', 'uv'].filter((k) => c[k]).map((k) => c[k].buffer),
    );
    send('ready', { ...preview, name }, transfers);
  } catch (error) {
    send('error', {
      code: ERROR_CODES.includes(error.code) ? error.code : 'invalid',
    });
  } finally {
    busy = false;
  }
};
