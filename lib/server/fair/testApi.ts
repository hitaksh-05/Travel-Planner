import { GET as getFair } from '@/app/api/v1/trips/[id]/fair/route';
import { PUT as setBasics } from '@/app/api/v1/trips/[id]/fair/basics/route';
import { DELETE as removeAnswer, PUT as setAnswer } from '@/app/api/v1/trips/[id]/fair/mine/route';
import { POST as suggest } from '@/app/api/v1/trips/[id]/fair/rounds/route';
import { callRoute } from '../testing';

/** Only for tests. The routes of group planning, called as one person. */
export function fairApi(user?: string) {
  const at = (id: string) => ({ user, params: { id } });
  return {
    view: (id: string) => callRoute(getFair, at(id)),
    basics: (id: string, body: object) => callRoute(setBasics, { ...at(id), method: 'PUT', body }),
    answer: (id: string, body: object) => callRoute(setAnswer, { ...at(id), method: 'PUT', body }),
    forget: (id: string) => callRoute(removeAnswer, { ...at(id), method: 'DELETE' }),
    suggest: (id: string) => callRoute(suggest, { ...at(id), method: 'POST' }),
  };
}
