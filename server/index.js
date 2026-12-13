// Local entry point. On Netlify, netlify/server/index.mjs exports the same server without listen().
import server from './app.js';

const port = process.env.PORT || 8888;
server.listen(port, () => console.log(`clean-exit listening on :${port}`));
