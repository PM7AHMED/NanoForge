import { formatNumber, toDisplay } from '../../lib/units';
import type { ReactorSetup } from './reactorSetup';

export type ToolId = 'flask' | 'hotplate' | 'stirBar' | 'burette' | 'pipette' | 'rack';

export interface ToolInfo {
  name: string;
  purpose: string;
}

/** Arabic name and purpose of each piece of equipment, shown when it is hovered. */
export function toolInfo(id: ToolId, setup: ReactorSetup): ToolInfo {
  const capacity = formatNumber(toDisplay(setup.flask.capacity.value, 'mL'), 0);
  const interval = formatNumber(toDisplay(setup.aliquotIntervalS, 'min'), 0);
  switch (id) {
    case 'flask':
      return {
        name: `دورق مخروطي (Erlenmeyer) سعة ${capacity} mL`,
        purpose: 'وعاء التفاعل: عنقه الضيّق يقلّل التبخّر والتناثر أثناء التسخين والتحريك.',
      };
    case 'hotplate':
      return {
        name: 'سخّان بمحرّك مغناطيسي',
        purpose: 'يسخّن المحلول إلى درجة الحرارة المضبوطة ويدير قضيب التحريك بمجال مغناطيسي.',
      };
    case 'stirBar':
      return {
        name: 'قضيب التحريك المغناطيسي',
        purpose: 'قضيب مغلّف بالتفلون يدور في قاع الدورق فيبقى المحلول متجانساً.',
      };
    case 'burette':
      return {
        name: 'سحاحة (Burette)',
        purpose: 'تضيف محلول NaBH₄ قطرةً قطرة بمعدّل يضبطه الصمام خلال زمن الإضافة.',
      };
    case 'pipette':
      return {
        name: 'ماصّة مدرّجة (Pipette)',
        purpose: 'تنقل حجماً مقيساً من محلول السترات وتضيفه دفعةً واحدة إلى المحلول المغلي.',
      };
    case 'rack':
      return {
        name: 'حامل القوارير',
        purpose: `تُوضع فيه العيّنات المسحوبة كل ${interval} دقائق، مخفّفةً كما في بروتوكول UV-Vis. انقر قارورةً لفحصها.`,
      };
  }
}
