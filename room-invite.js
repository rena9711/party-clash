const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const version = '2';
const title = 'PARTY CLASH大乱斗｜多人房间';
const description = '点击加入房间，和朋友一起开战！';
const roomPath = '/multiplayer.html';
const imagePath = `/assets/party-clash-invite-v${version}.png`;
const roomPage = readFileSync(join(__dirname, 'public', 'multiplayer.html'), 'utf8');

function escapeAttribute(value) {
  return value.replace(/[&"<>]/g, char => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[char]);
}

function invitation(origin, code) {
  const image = new URL(imagePath, origin);
  const url = new URL(roomPath, origin);
  if (code) {
    url.searchParams.set('room', code);
    url.searchParams.set('invite', version);
  }
  return { code, version, title, description, url: url.href, image: image.href };
}

function inviteMeta({ url, image }) {
  return [
    `<meta name="description" content="${description}">`,
    `<meta name="party-clash:invite-version" content="${version}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:locale" content="zh_CN">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${escapeAttribute(url)}">`,
    `<meta property="og:image" content="${escapeAttribute(image)}">`,
    '<meta property="og:image:type" content="image/png">',
    '<meta property="og:image:width" content="400">',
    '<meta property="og:image:height" content="400">',
    '<meta property="og:image:alt" content="PARTY CLASH">',
    `<link rel="image_src" href="${escapeAttribute(image)}">`,
  ].join('\n');
}

function roomCode(value) {
  return typeof value === 'string' && /^[a-f0-9]{6}$/i.test(value) ? value.toUpperCase() : '';
}

function requestOrigin(req) {
  return new URL(process.env.RENDER_EXTERNAL_URL || `${req.protocol}://${req.get('host')}`).origin;
}

module.exports = function mountRoomInvite(app) {
  app.get('/api/room-invite', (req, res) => {
    const code = roomCode(req.query.room);
    if (!code) return res.status(400).json({ error: '请输入有效的6位房间码' });
    let origin;
    try {
      origin = requestOrigin(req);
    } catch {
      return res.sendStatus(400);
    }
    res.set('Cache-Control', 'no-cache').json(invitation(origin, code));
  });

  app.get(['/', '/index.html', roomPath], (req, res, next) => {
    const code = roomCode(req.query.room);
    if (!/^\/multiplayer\.html\/?$/i.test(req.path) && !code) return next();

    let origin;
    try {
      origin = requestOrigin(req);
    } catch {
      return res.sendStatus(400);
    }

    res.set('Cache-Control', 'no-cache');
    const head = `<title>${title}</title>\n${inviteMeta(invitation(origin, code))}\n`;
    res.type('html').send(roomPage.replace(/<title>[^<]*<\/title>/, head));
  });
};
