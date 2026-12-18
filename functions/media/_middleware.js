// Cloudflare Pages віддає статичні файли без підтримки Range: на запит шматка файлу
// завжди приходить 200 і весь файл. Safari на iPhone (і браузер Instagram на iPhone)
// тоді не програє відео. Тому для відео з /media/ відповідь 206 з потрібним шматком
// збирається тут. На хостингу, який сам підтримує Range, цей файл не потрібен.

export async function onRequest({ request, next }) {
  const res = await next();
  const type = res.headers.get('Content-Type') || '';
  if (res.status !== 200 || !type.startsWith('video/')) return res;

  const range = request.headers.get('Range');
  const ifRange = request.headers.get('If-Range');
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  const whole = request.method !== 'GET' || !m || (m[1] === '' && m[2] === '') ||
    (ifRange && ifRange !== res.headers.get('ETag'));
  if (whole) {
    const full = new Response(res.body, res);
    full.headers.set('Accept-Ranges', 'bytes');
    return full;
  }

  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start;
  let end;
  if (m[1] === '') {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' },
    });
  }

  const headers = new Headers(res.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(buf.slice(start, end + 1), { status: 206, headers });
}
