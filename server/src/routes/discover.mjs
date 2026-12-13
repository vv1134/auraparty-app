import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';

const createPostSchema = z.object({
  topic: z.enum(['Party', 'Family', 'CP Life', 'Game']).optional().default('Party'),
  content: z.string().trim().min(2).max(400),
  imageTag: z.string().trim().max(40).optional().default(''),
  imageDataUrl: z.string().max(3_500_000).optional().default(''),
});

function savePostImageDataUrl(dataUrl, postId, uploadsDir) {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) {
    const err = new Error('Post photo must be a PNG, JPG, or WEBP image.');
    err.statusCode = 400;
    throw err;
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 2_500_000) {
    const err = new Error('Post photo must be under 2.5 MB.');
    err.statusCode = 400;
    throw err;
  }
  fs.mkdirSync(uploadsDir, { recursive: true });
  const filename = `post_${postId.replace(/[^a-zA-Z0-9_-]/g, '')}_${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, filename), buffer);
  return `/uploads/${filename}`;
}

const commentSchema = z.object({
  content: z.string().trim().min(1).max(200),
});

/**
 * Creates social feed (Discover) posts, photo moments, topics, likes, and comments routes.
 */
export function createDiscoverRouter({ db, requireAuth, uploadsDir }) {
  const router = Router();

  router.get('/topics', requireAuth, (_req, res) => {
    const counts = db
      .prepare('SELECT topic, COUNT(*) AS cnt FROM posts GROUP BY topic')
      .all();
    const byTopic = Object.fromEntries(counts.map((c) => [c.topic, c.cnt]));
    res.json({
      topics: [
        { id: 'Party', label: '#Party', icon: '👑', count: byTopic.Party || 0 },
        { id: 'Family', label: '#Family', icon: '🏠', count: byTopic.Family || 0 },
        { id: 'CP Life', label: '#CP Life', icon: '💛', count: byTopic['CP Life'] || 0 },
        { id: 'Game', label: '#Game', icon: '🎮', count: byTopic.Game || 0 },
      ],
    });
  });

  router.get('/posts', requireAuth, (req, res) => {
    const tab = String(req.query.tab || 'popular');
    const topic = req.query.topic ? String(req.query.topic) : '';

    let join = '';
    let whereParts = [];
    const params = [];

    if (tab === 'following') {
      join = 'JOIN follows f ON f.following_id = p.user_id AND f.follower_id = ?';
      params.push(req.user.id);
    }
    if (topic) {
      whereParts.push('p.topic = ?');
      params.push(topic);
    }

    const whereClause = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';
    const orderClause =
      tab === 'latest'
        ? 'ORDER BY p.created_at DESC'
        : 'ORDER BY p.likes_count DESC, p.created_at DESC';

    const rows = db
      .prepare(
        `SELECT p.*, u.name AS author_name, u.uid AS author_uid, u.avatar_url AS author_avatar,
                u.gender AS author_gender, u.age AS author_age, u.vip_level AS author_vip,
                u.user_level AS author_level, u.equipped_frame AS author_frame, u.equipped_badge AS author_badge,
                EXISTS(SELECT 1 FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = ?) AS liked_by_me
         FROM posts p
         JOIN users u ON u.id = p.user_id
         ${join}
         ${whereClause}
         ${orderClause}
         LIMIT 40`
      )
      .all(req.user.id, ...params);

    res.json({ posts: rows });
  });

  router.post('/posts', requireAuth, (req, res) => {
    const parsed = createPostSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const postId = `post_${crypto.randomUUID()}`;
    let imageUrl = '';
    if (parsed.data.imageDataUrl && uploadsDir) {
      try {
        imageUrl = savePostImageDataUrl(parsed.data.imageDataUrl, postId, uploadsDir);
      } catch (err) {
        return res.status(err.statusCode || 400).json({ error: err.message });
      }
    }
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO posts (id, user_id, topic, content, image_tag, image_url, likes_count, comments_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)`
    ).run(postId, req.user.id, parsed.data.topic, parsed.data.content, parsed.data.imageTag, imageUrl, now);

    const post = db
      .prepare(
        `SELECT p.*, u.name AS author_name, u.uid AS author_uid, u.avatar_url AS author_avatar,
                u.gender AS author_gender, u.age AS author_age, u.vip_level AS author_vip,
                u.user_level AS author_level, u.equipped_frame AS author_frame, u.equipped_badge AS author_badge,
                0 AS liked_by_me
         FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?`
      )
      .get(postId);

    res.status(201).json({ post });
  });

  router.delete('/posts/:postId', requireAuth, (req, res) => {
    const post = db.prepare('SELECT id, user_id FROM posts WHERE id = ?').get(req.params.postId);
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.user_id !== req.user.id && req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Cannot delete another user post' });
    }
    db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
    res.json({ ok: true });
  });

  router.post('/posts/:postId/like', requireAuth, (req, res) => {
    const { postId } = req.params;
    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const existing = db
      .prepare('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?')
      .get(postId, req.user.id);

    if (existing) {
      db.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').run(postId, req.user.id);
      db.prepare('UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(postId);
    } else {
      db.prepare('INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)').run(
        postId,
        req.user.id,
        new Date().toISOString()
      );
      db.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?').run(postId);
    }

    const updated = db.prepare('SELECT likes_count FROM posts WHERE id = ?').get(postId);
    res.json({ liked: !existing, likesCount: updated.likes_count });
  });

  router.get('/posts/:postId/comments', requireAuth, (req, res) => {
    const comments = db
      .prepare(
        `SELECT c.*, u.name AS author_name, u.avatar_url AS author_avatar
         FROM post_comments c JOIN users u ON u.id = c.user_id
         WHERE c.post_id = ? ORDER BY c.created_at ASC`
      )
      .all(req.params.postId);
    res.json({ comments });
  });

  router.post('/posts/:postId/comments', requireAuth, (req, res) => {
    const parsed = commentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }
    const { postId } = req.params;
    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const cmtId = `cmt_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO post_comments (id, post_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(cmtId, postId, req.user.id, parsed.data.content, now);
    db.prepare('UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?').run(postId);

    res.status(201).json({
      comment: {
        id: cmtId,
        post_id: postId,
        user_id: req.user.id,
        author_name: req.user.name,
        author_avatar: req.user.avatar_url,
        content: parsed.data.content,
        created_at: now,
      },
    });
  });

  return router;
}
