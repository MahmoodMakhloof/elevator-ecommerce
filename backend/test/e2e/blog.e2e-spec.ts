import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Blog (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;
  let categoryId: string;
  let categorySlug: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');

    const cat = await prisma.blogCategory.create({
      data: { name: 'News', slug: 'news', isActive: true },
    });
    categoryId = cat.id;
    categorySlug = cat.slug;

    // A published post and a draft post for visibility checks.
    await prisma.blogPost.create({
      data: {
        slug: 'published-one',
        title: 'Published One',
        content: '<p>published body</p>',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        categoryId,
      },
    });
    await prisma.blogPost.create({
      data: {
        slug: 'draft-one',
        title: 'Draft One',
        content: '<p>draft body</p>',
        status: 'DRAFT',
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /blog-posts (public)', () => {
    it('200: returns only PUBLISHED posts', async () => {
      const res = await http().get(`${P}/blog-posts`).expect(200);
      const slugs = res.body.items.map((p: any) => p.slug);
      expect(slugs).toContain('published-one');
      expect(slugs).not.toContain('draft-one');
      expect(res.body).toMatchObject({ page: 1 });
    });

    it('200: filters by categorySlug', async () => {
      const res = await http()
        .get(`${P}/blog-posts?categorySlug=${categorySlug}`)
        .expect(200);
      for (const p of res.body.items) expect(p.category.slug).toBe(categorySlug);
    });
  });

  describe('GET /blog-posts/slug/:slug (public)', () => {
    it('200: returns a published post by slug', async () => {
      const res = await http().get(`${P}/blog-posts/slug/published-one`).expect(200);
      expect(res.body).toMatchObject({ slug: 'published-one', title: 'Published One' });
    });

    it('404: a draft is not publicly reachable by slug', async () => {
      await http().get(`${P}/blog-posts/slug/draft-one`).expect(404);
    });
  });

  describe('POST /blog-posts (admin only)', () => {
    const valid = { title: 'Hello World', content: '<p>hi</p>' };

    it('401: without token', async () => {
      await http().post(`${P}/blog-posts`).send(valid).expect(401);
    });

    it('403: CUSTOMER cannot create', async () => {
      await http().post(`${P}/blog-posts`).set(auth(customer)).send(valid).expect(403);
    });

    it('400: missing title', async () => {
      await http()
        .post(`${P}/blog-posts`)
        .set(auth(admin))
        .send({ content: '<p>x</p>' })
        .expect(400);
    });

    it('201: creates a draft with an auto-generated slug', async () => {
      const res = await http()
        .post(`${P}/blog-posts`)
        .set(auth(admin))
        .send(valid)
        .expect(201);
      expect(res.body).toMatchObject({
        title: 'Hello World',
        slug: 'hello-world',
        status: 'DRAFT',
      });
      expect(res.body.publishedAt).toBeNull();
    });

    it('201: sanitizes script tags out of the stored content', async () => {
      const res = await http()
        .post(`${P}/blog-posts`)
        .set(auth(admin))
        .send({ title: 'Dirty', content: '<p>safe</p><script>alert(1)</script>' })
        .expect(201);
      expect(res.body.content).toContain('safe');
      expect(res.body.content).not.toContain('<script');

      const db = await getPrisma(app).blogPost.findUnique({ where: { id: res.body.id } });
      expect(db!.content).not.toContain('<script');
    });

    it('201: a second "Hello World" gets a suffixed slug', async () => {
      const res = await http()
        .post(`${P}/blog-posts`)
        .set(auth(admin))
        .send({ title: 'Hello World', content: '<p>dup</p>' })
        .expect(201);
      expect(res.body.slug).toBe('hello-world-2');
    });
  });

  describe('publish flow + admin listing', () => {
    let draftId: string;

    it('creates a draft then publishes it (publishedAt is set)', async () => {
      const created = await http()
        .post(`${P}/blog-posts`)
        .set(auth(admin))
        .send({ title: 'To Publish', content: '<p>body</p>' })
        .expect(201);
      draftId = created.body.id;
      expect(created.body.status).toBe('DRAFT');

      // Not visible publicly yet.
      await http().get(`${P}/blog-posts/slug/${created.body.slug}`).expect(404);

      const published = await http()
        .patch(`${P}/blog-posts/${draftId}`)
        .set(auth(admin))
        .send({ status: 'PUBLISHED' })
        .expect(200);
      expect(published.body.status).toBe('PUBLISHED');
      expect(published.body.publishedAt).not.toBeNull();

      // Now visible publicly.
      await http().get(`${P}/blog-posts/slug/${created.body.slug}`).expect(200);
    });

    it('admin listing includes drafts; public listing does not', async () => {
      const adminList = await http()
        .get(`${P}/blog-posts/admin?status=DRAFT`)
        .set(auth(admin))
        .expect(200);
      for (const p of adminList.body.items) expect(p.status).toBe('DRAFT');

      await http().get(`${P}/blog-posts/admin`).expect(401);
    });
  });

  describe('DELETE /blog-posts/:id (admin only)', () => {
    it('404: nonexistent post', async () => {
      await http().delete(`${P}/blog-posts/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: admin deletes a post', async () => {
      const created = await http()
        .post(`${P}/blog-posts`)
        .set(auth(admin))
        .send({ title: 'Trash Me', content: '<p>x</p>' })
        .expect(201);
      const res = await http()
        .delete(`${P}/blog-posts/${created.body.id}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.message).toMatch(/deleted/i);
    });
  });

  describe('blog categories', () => {
    it('GET /blog-categories (public) returns active categories', async () => {
      const res = await http().get(`${P}/blog-categories`).expect(200);
      const slugs = res.body.map((c: any) => c.slug);
      expect(slugs).toContain('news');
    });

    it('403: CUSTOMER cannot create a category', async () => {
      await http()
        .post(`${P}/blog-categories`)
        .set(auth(customer))
        .send({ name: 'Tips' })
        .expect(403);
    });

    it('201: admin creates a category with an auto slug', async () => {
      const res = await http()
        .post(`${P}/blog-categories`)
        .set(auth(admin))
        .send({ name: 'Maintenance Tips' })
        .expect(201);
      expect(res.body.slug).toBe('maintenance-tips');
    });
  });
});
