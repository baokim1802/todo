// Reads which videos are in a playlist of YouTube. YouTube's own player says it, without a key: it is on the page for a moment, and nobody sees it.

const PLAYER = 'https://www.youtube-nocookie.com'; // index.html allows the page to show this address
const ASK_MS = 250; // how often the player is asked until it answers
const GIVE_UP_MS = 12_000;

/** The ids of the videos in a playlist, in their order. Empty when it is private, when it does not exist, and without internet. */
export function readPlaylist(id) {
  const frame = document.createElement('iframe');
  frame.src = `${PLAYER}/embed/videoseries?${new URLSearchParams({ list: id, enablejsapi: 1, origin: location.origin })}`;
  frame.referrerPolicy = 'strict-origin-when-cross-origin'; // the player does not start when it does not know who asks
  frame.inert = true;
  frame.ariaHidden = 'true';
  frame.style.cssText = 'position: fixed; left: -999px; width: 200px; height: 200px; border: 0';
  return new Promise((resolve) => {
    const stop = new AbortController();
    const finish = (videos) => { stop.abort(); clearInterval(asking); clearTimeout(giveUp); frame.remove(); resolve(videos); };
    const asking = setInterval(() => frame.contentWindow.postMessage(JSON.stringify({ event: 'listening' }), PLAYER), ASK_MS);
    const giveUp = setTimeout(finish, GIVE_UP_MS, []);
    window.addEventListener('message', ({ source, data }) => {
      if (source !== frame.contentWindow) return;
      const { event, info } = JSON.parse(data);
      if (info?.playlist?.length) finish(info.playlist);
      else if (event === 'onError') finish([]);
    }, { signal: stop.signal });
    document.body.append(frame);
  });
}
