// The council codebook defines 问 as a question. Flyweight v1 adds six local subjects.
// Exact phrases only: other questions keep their wording and use the normal chat path.
export const subjects = [
  ['S', 'How fast is the car driving on the E40?', 'Hoe snel rijdt de auto op de E40?'],
  ['L', 'Which lane does Gabriel move into?', 'Naar welke rijstrook rijdt Gabriel?'],
  ['T', 'How long does one animation loop last?', 'Hoe lang duurt één ronde van de animatie?'],
  ['C', 'What is the command to watch this animation in my terminal?', 'Met welk commando bekijk ik de animatie in mijn terminal?'],
  ['B', 'How many completion tokens can Flyweight use per answer?', 'Hoeveel completiontokens mag Flyweight per antwoord gebruiken?'],
  ['H', 'Where is the Flyweight chat function hosted?', 'Waar wordt de chatfunctie van Flyweight gehost?'],
];

const phrases = new Map();
const meanings = new Map();
for (const [subject, en, nl] of subjects) {
  for (const [language, phrase] of [['en', en], ['nl', nl]]) {
    const code = '问 ' + subject + (language === 'nl' ? ' nl' : '');
    phrases.set(phrase.toLowerCase().replace(/\?$/, ''), code);
    meanings.set(code, {subject, language, phrase});
  }
}

export function packQuestion(text) {
  return phrases.get(text.trim().toLowerCase().replace(/\?$/, '')) ?? text;
}
export function readQuestion(text) { return meanings.get(text); }
