import worldDef from '../../data/world.json';
import { buildWorld, type World } from './world';

/** rooms/*.txt をすべて読み込み、data/world.json の配置でワールドを作る。 */
export function loadWorld(): World {
  const files = import.meta.glob('../../rooms/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const texts: Record<string, string> = {};
  for (const [path, text] of Object.entries(files)) {
    texts[path.replace(/^.*\/(.+)\.txt$/, '$1')] = text;
  }
  return buildWorld(worldDef, texts);
}
