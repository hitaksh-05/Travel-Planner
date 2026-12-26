/** Which painting stands for which city. Apart from the painter, so that pages can know without loading it. */
export type SceneName = 'rome' | 'tokyo' | 'paris' | 'domes' | 'towers' | 'peaks' | 'coast';

/** `wide` leaves the middle top to a title, `banner` the left to a heading; `tile` puts the landmark in the middle. */
export type Framing = 'wide' | 'banner' | 'tile';

const SCENES: Record<string, SceneName> = {
  rome: 'rome', tokyo: 'tokyo', paris: 'paris', kyoto: 'tokyo',
  venice: 'domes', florence: 'domes', istanbul: 'domes', jaipur: 'domes', jodhpur: 'domes', udaipur: 'domes', agra: 'domes', delhi: 'domes', 'abu-dhabi': 'domes', bangkok: 'domes',
  london: 'towers', newyork: 'towers', dubai: 'towers', singapore: 'towers', sydney: 'towers', barcelona: 'towers', amsterdam: 'towers', osaka: 'towers',
  munnar: 'peaks', shimla: 'peaks', manali: 'peaks', solang: 'peaks', guwahati: 'peaks', shillong: 'peaks', cherrapunji: 'peaks',
};
export const sceneOf = (cityKey: string): SceneName => SCENES[cityKey] ?? 'coast';
