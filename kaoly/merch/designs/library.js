import {assets} from '../assets.js';

const library=await assets();
for (const link of document.querySelectorAll('a[data-file-key]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url=library.url(link.dataset.fileKey);
    if (!url.startsWith('blob:')) return;
    event.preventDefault();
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
