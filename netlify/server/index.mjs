// Netlify Server entry: a default-exported http.Server that doesn't call listen().
// WebSockets reach it through the server's upgrade event (ws in server/live.js).
export { default } from '../../server/app.js';
