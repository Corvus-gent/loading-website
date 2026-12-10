export async function api(body, query = '') {
  const options = {credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15000)};
  if (body) Object.assign(options, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  let response;
  try {
    response = await fetch('/api/legion' + query, options);
  } catch (error) {
    throw Error(error.name === 'TimeoutError' ? 'The Legion service took too long to respond.' : 'Could not reach the Legion service.');
  }
  let data;
  try {
    data = await response.json();
  } catch {
    const message = response.ok ? 'The Legion service returned an unreadable response.' : `The Legion service returned HTTP ${response.status}. Please try again later.`;
    throw Object.assign(Error(message), {status: response.status});
  }
  if (!response.ok) throw Object.assign(Error(data?.error || `The Legion service returned HTTP ${response.status}.`), {status: response.status});
  return data;
}
export function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
export async function copy(value,button){try{await navigator.clipboard.writeText(value);const before=button.textContent;button.textContent='Copied ✓';setTimeout(()=>button.textContent=before,2000);}catch{const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.top='10px';document.body.append(t);t.focus();t.select();if(document.execCommand('copy')){t.remove();button.textContent='Copied ✓';}else button.textContent='Select and copy the text above.';}}
