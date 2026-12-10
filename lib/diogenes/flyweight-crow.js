import {packQuestion, readQuestion} from '../../js/site/flyweight-crow.js';

const answers = {
  S: ['139 km/h.', '139 km/u.'],
  L: ['From lane 1 on the right into lane 2 in the middle.', 'Van rijstrook 1 rechts naar rijstrook 2 in het midden.'],
  T: ['One loop takes 5.75 seconds.', 'Eén ronde duurt 5,75 seconden.'],
  C: ['curl -sN https://corvus.gent/middenstrook', 'curl -sN https://corvus.gent/middenstrook'],
  B: ['At most 96 completion tokens per model call.', 'Maximaal 96 completiontokens per modelaanroep.'],
  H: ['The Node.js function runs on Vercel in Frankfurt (fra1).', 'De Node.js-functie draait op Vercel in Frankfurt (fra1).'],
};

export function answerCrow(text) {
  const meaning = readQuestion(packQuestion(text));
  if (meaning) return answers[meaning.subject][meaning.language === 'nl' ? 1 : 0];
}
