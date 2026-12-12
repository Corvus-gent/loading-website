import {fileURLToPath} from 'node:url';
import {kaolyTask} from './compiler.mjs';

const directory = fileURLToPath(new URL('../../kaoly/merch/objets/', import.meta.url));
kaolyTask('object_pages', [directory]);
