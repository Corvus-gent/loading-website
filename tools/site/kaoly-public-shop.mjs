import {fileURLToPath} from 'node:url';
import {kaolyTask} from '../kaoly/compiler.mjs';

const root = new URL('../../kaoly/merch/', import.meta.url);
const items = new URL('../kaoly/storefront-items.json', import.meta.url);
kaolyTask('public_shop', [process.argv[2] || fileURLToPath(root), fileURLToPath(items)]);
