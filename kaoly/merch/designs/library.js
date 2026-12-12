import {assets} from '../assets.js';

for (const link of document.querySelectorAll('a[data-file-key]')) {
  link.addEventListener('click', async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const url=(await assets()).url(link.dataset.fileKey);
    const download=document.createElement('a');
    download.href=url;
    download.download=link.download;
    download.click();
  });
}

const search=document.querySelector('input[type="search"]');
const list=document.querySelector('.files');
const rows=Array.from(list.children);
const empty=document.querySelector('.empty');
search.closest('label').hidden=false;
search.addEventListener('input',()=>{
  const query=search.value.trim().toLowerCase();
  let matches=0;
  for (const row of rows) {
    row.hidden=!row.dataset.key.toLowerCase().includes(query);
    if(!row.hidden) matches++;
  }
  empty.hidden=matches!==0;
});
