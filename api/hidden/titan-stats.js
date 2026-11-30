const { verifyAccessToken } = require('../../lib/hidden/tokens');
const { getTitanStats } = require('../../lib/lootlog-stats');

// Statystyki zabitych tytanów dla strony /stats — tylko po zalogowaniu przez Discorda (te same role co tajne dodatki).
module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!verifyAccessToken(token)) return res.status(401).json({ error: 'unauthorized' });

    try {
        res.status(200).json(await getTitanStats());
    } catch (e) {
        console.error(e);
        const status = e?.status;
        let error = 'server';
        if (e.message?.startsWith('Brak')) error = 'config';
        else if (status === 401 || status === 403) error = 'lootlog_auth';
        else if (status === 429) error = 'lootlog_limit';
        res.status(502).json({ error });
    }
};
