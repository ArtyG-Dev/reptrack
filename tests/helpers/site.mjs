/* The site the browser tests drive: a local static server by default, or any
 * deployed copy named by REPTRACK_SITE, so the same checks that gate a change
 * can be run against the live site:
 *
 *   REPTRACK_SITE=https://artyg-dev.github.io/reptrack/ node --test tests/visuals.test.js
 *
 * `root` always ends in "/"; pages are root + "index.html" etc.
 */

import { listen } from '../../scripts/serve.mjs';

export async function openSite() {
  const remote = process.env.REPTRACK_SITE;
  if (remote) {
    return { root: remote.replace(/\/?$/, '/'), remote: true, close: async () => {} };
  }
  const { server, port } = await listen(0);
  return {
    root: `http://127.0.0.1:${port}/`,
    remote: false,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}
