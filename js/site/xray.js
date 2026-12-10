export function xrayPanel(xray) {
  const details = document.createElement('details');
  const heading = document.createElement('summary');
  heading.textContent = 'X-ray';
  const report = document.createElement('p');
  const pct = n => n == null ? 'unavailable' : (n * 100).toFixed(1) + '%';
  report.textContent = [xray.mode, 'Prompt tokens ' + (xray.promptTokens ?? 'unavailable'),
    'Completion tokens vs Flyweight allowance ' + (xray.completionTokens ?? 'unavailable') + ' / ' + xray.completionLimit + ' (' + pct(xray.completionShare) + ')',
    'Flyweight model calls today (UTC) ' + (xray.callsToday ?? 'unavailable') + ' / ' + xray.dailyLimit + ' (' + pct(xray.dailyShare) + ')'].join(' · ');
  details.append(heading, report);
  return details;
}
