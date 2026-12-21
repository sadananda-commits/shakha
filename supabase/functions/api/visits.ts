import { sb } from './lib.ts';

export const actions = {
  hitVisitCounter: async (_p: any) => {
    const { data, error } = await sb.rpc('hit_counter');
    if (error) throw new Error(error.message);
    return { visits: Number(data) };
  },
};
