// Ticks once a second. It runs as a worker, because a browser slows down the timers of a page that you do not look at.
const SECOND = 1000;
setInterval(() => postMessage(null), SECOND);
