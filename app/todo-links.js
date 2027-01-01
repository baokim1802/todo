// The link of a challenge, like a video or a playlist of YouTube. Nothing here is saved or shown.

const WEB = ['http:', 'https:'];
const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/i;
const YOUTUBE = /^((www|m|music)\.)?youtube\.com$|^youtu\.be$/;
const PLAYLIST = /^PL[\w-]+$/; // other lists, like a mix, are different for everybody

/** What was typed as a whole address, or null when it is not one: "youtu.be/abc" -> "https://youtu.be/abc" */
export function readLink(typed) {
  const text = typed.trim();
  const address = HAS_SCHEME.test(text) ? text : `https://${text}`;
  if (!URL.canParse(address)) return null;
  const { protocol, hostname, href } = new URL(address);
  return WEB.includes(protocol) && hostname.includes('.') ? href : null;
}

export const isYoutube = (link) => YOUTUBE.test(new URL(link).hostname);

/** The playlist in a link: { id, index }. `index` is the number of the video that the link opens, or null when it has none. Null for a link without a playlist. */
export function playlistOf(link) {
  const { searchParams } = new URL(link);
  const id = searchParams.get('list') ?? '';
  if (!isYoutube(link) || !PLAYLIST.test(id)) return null;
  const index = Number(searchParams.get('index'));
  return { id, index: Number.isInteger(index) && index > 0 ? index : null };
}

/** The page with all videos of a playlist. */
export const playlistPage = (id) => `https://www.youtube.com/playlist?list=${id}`;
/**
 * The link for one day of a challenge. With a playlist each day has its own video, and day 1 has the video with the number `first_video`.
 * `videos` has the ids of the playlist. A day after the last video opens the playlist. While they are not known, YouTube has to find
 * the video by its number. Its website does that, but its app on a phone or tablet does not.
 */
export function linkOn({ link, first_video, videos = [] }, number) {
  const list = playlistOf(link);
  if (!list) return link;
  const index = first_video + number - 1;
  if (!videos.length) return `${playlistPage(list.id)}&playnext=1&index=${index}`;
  const video = videos[index - 1];
  return video ? `https://www.youtube.com/watch?v=${video}` : playlistPage(list.id);
}
