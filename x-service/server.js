import express from 'express';
import dotenv from 'dotenv';
import { TwitterApi } from 'twitter-api-v2';

dotenv.config({ path: '../.env' });

const required = [
  'X_API_KEY',
  'X_API_SECRET',
  'X_ACCESS_TOKEN',
  'X_ACCESS_TOKEN_SECRET',
];

const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing env vars: ${missing.join(', ')}`);
  process.exit(1);
}

const app = express();
app.use(express.json());

const client = new TwitterApi({
  appKey: process.env.X_API_KEY,
  appSecret: process.env.X_API_SECRET,
  accessToken: process.env.X_ACCESS_TOKEN,
  accessSecret: process.env.X_ACCESS_TOKEN_SECRET,
});

const roClient = process.env.X_BEARER_TOKEN
  ? new TwitterApi(process.env.X_BEARER_TOKEN)
  : null;

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/x/post', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text is required' });
    }
    const result = await client.v2.tweet(text);
    return res.json({ ok: true, result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.data || err?.message || String(err) });
  }
});

app.post('/x/reply', async (req, res) => {
  try {
    const { text, replyToTweetId } = req.body;
    if (!text || !replyToTweetId) {
      return res.status(400).json({ error: 'text and replyToTweetId are required' });
    }
    const result = await client.v2.reply(text, replyToTweetId);
    return res.json({ ok: true, result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.data || err?.message || String(err) });
  }
});

app.post('/x/like', async (req, res) => {
  try {
    const { tweetId } = req.body;
    if (!tweetId) return res.status(400).json({ error: 'tweetId is required' });
    const me = await client.v2.me();
    const result = await client.v2.like(me.data.id, tweetId);
    return res.json({ ok: true, result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.data || err?.message || String(err) });
  }
});

app.post('/x/follow', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    const me = await client.v2.me();
    const result = await client.v2.follow(me.data.id, userId);
    return res.json({ ok: true, result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.data || err?.message || String(err) });
  }
});

app.get('/x/mentions', async (req, res) => {
  try {
    const maxResults = Number(req.query.maxResults || 10);
    const rw = client.readWrite;
    const me = await rw.v2.me();
    const result = await rw.v2.userMentionTimeline(me.data.id, {
      max_results: Math.min(Math.max(maxResults, 5), 100),
      expansions: ['author_id'],
      'tweet.fields': ['created_at', 'public_metrics', 'conversation_id'],
      'user.fields': ['username', 'name', 'verified'],
    });
    return res.json({ ok: true, result });
  } catch (err) {
    if (!roClient) {
      return res.status(500).json({ ok: false, error: err?.data || err?.message || String(err) });
    }
    try {
      const me = await client.v2.me();
      const result = await roClient.v2.userMentionTimeline(me.data.id, {
        max_results: 10,
      });
      return res.json({ ok: true, result });
    } catch (err2) {
      return res.status(500).json({ ok: false, error: err2?.data || err2?.message || String(err2) });
    }
  }
});

const port = Number(process.env.X_SERVICE_PORT || 8787);
app.listen(port, () => {
  console.log(`x-service listening on http://127.0.0.1:${port}`);
});
