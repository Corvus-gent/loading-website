const garments = [];
const hoodieChest = ['chest-yellow'];
const hoodieTrim = ['double-front', ...hoodieChest];
const hoodieBack = ['double-back'];
const teeChest = ['tee-signature'];
function add(id, fr, en, front, back, focus = 'back') {
  garments.push({id, fr, en, front, back, focus, garment: id.startsWith('h') ? 'hoodie' : 'tee'});
}
add('h0', 'Sweat vierge', 'Blank hoodie', [], [], 'front');
add('h1', 'Petit ovale jaune sur la poitrine', 'Small yellow chest oval', hoodieChest, [], 'front');
add('h1-tonal', 'Ovale ton sur ton', 'Tonal chest oval', ['chest-tonal'], [], 'front');
add('h2', 'Deux rayures par manche', 'Two stripes per sleeve', hoodieTrim, hoodieBack, 'front');
add('h2-single', 'Une rayure par manche', 'One stripe per sleeve', ['single-front', ...hoodieChest], ['single-back'], 'front');
add('h3', 'Une ligne en haut du dos', 'One line high on the back', hoodieTrim, [...hoodieBack, 'hood-small']);
add('h4', 'Lettrage sur tout le dos', 'Full back lettering', hoodieTrim, [...hoodieBack, 'hood-full']);
add('t0', 'Signature cobalt sur la poitrine', 'Cobalt chest signature', teeChest, [], 'front');
add('t1', 'LONG WAY home. au dos', 'LONG WAY home. back print', teeChest, ['tee-full']);
add('t1-word', 'Petit KAOLY entre les lignes', 'Small KAOLY between lines', teeChest, ['tee-word']);
add('t2', 'Motif réduit à 60 %', 'Back print at 60%', teeChest, ['tee-small']);
add('t3', 'Motif du dos en bleu marine', 'Navy back print', teeChest, ['tee-navy']);
const details = {
  pixel: ['Angle pixel orange', 'Orange pixel corner'],
  oval: ['Ovale Kaoly', 'Kaoly oval'],
  stripe: ['Double rayure jaune', 'Double yellow stripe'],
  cobalt: ['Touche de cobalt', 'Cobalt accent']
};
for (const item of ['h', 't']) {
  for (const [detail, names] of Object.entries(details)) {
    add(item + '-neck-' + detail, ...names, item === 'h' ? [] : teeChest, [item + '-neck-' + detail]);
  }
}
export const variants = garments;
export const ladder = [['h0', 'h1', 'h2', 'h3', 'h4'], ['t0', 't1', 't2', 't3']];
export const findVariant = id => variants.find(v => v.id === id);
const tests = [];
function pair(id, fr, en, a, b, side, lower = 'A') {
  tests.push({id, fr, en, a, b, side, lower});
}
pair('ab1', 'Couleur de l’ovale', 'Chest oval colour', ['h1'], ['h1-tonal'], 'front', 'h0');
pair('ab2', 'Rayures ou manche unie', 'Stripes or plain sleeves', ['h2'], ['h1'], 'front', 'B');
pair('ab2b', 'Une ou deux rayures', 'One or two stripes', ['h2-single'], ['h2'], 'front');
pair('ab3', 'Une ligne au dos ou dos uni', 'One back line or a plain back', ['h2'], ['h3'], 'back');
pair('ab4', 'Surface imprimée au dos', 'Size of the back statement', ['h3'], ['h4'], 'back');
pair('ab5', 'Petit KAOLY dans le motif', 'Small KAOLY within the lockup', ['t1-word'], ['t1'], 'back', 'B');
pair('ab6', 'Échelle du motif', 'Back print scale', ['t1'], ['t2'], 'back');
pair('ab7', 'Couleur du motif', 'Back print colour', ['t2'], ['t3'], 'back');
for (const [id,other] of [['ab8','oval'],['ab8b','stripe'],['ab8c','cobalt']]) {
  pair(id, 'Signature à la nuque', 'Back-neck signature', ['h-neck-pixel','t-neck-pixel'], ['h-neck-'+other,'t-neck-'+other], 'back', 'plain');
}
export const comparisons = tests;
export const imageKey = (v, side) => [v.garment, side, ...v[side]].join('-');
