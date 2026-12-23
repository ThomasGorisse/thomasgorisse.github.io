// Tells the site's page counter that a file was opened or saved, and why one was not.
// Closed words only: never a file name, a size or anything read in the file.
// Does nothing when the counter is off (Do Not Track, Global Privacy Control, embeds).
export function countViewer(viewer, isSample = () => false) {
  function send() {
    window.dataLayer?.push(arguments);
  }
  const source = () => (isSample() ? 'sample' : 'file');
  viewer.addEventListener('ready', ({ detail }) =>
    send('event', 'viewer_open', {
      viewer_format: detail.format,
      viewer_source: source(),
    }),
  );
  viewer.addEventListener('error', ({ detail }) =>
    send('event', 'viewer_error', {
      viewer_reason: detail.code,
      viewer_source: source(),
    }),
  );
  return (format) =>
    send('event', 'viewer_save', {
      viewer_format: format,
      viewer_source: source(),
    });
}
