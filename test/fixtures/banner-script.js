/* global document */
// Sets a tracking cookie until the visitor has chosen, and draws the banner.
if (!document.cookie.includes('consent=')) {
  document.cookie = '_ga=GA1.1.1.1; max-age=3600';
  for (const [label, value] of [['Accept all', 'all'], ['Reject all', 'necessary']]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
      document.cookie = '_ga=; max-age=0';
      document.cookie = `consent=${value}; max-age=3600`;
    };
    document.body.append(button);
  }
}
