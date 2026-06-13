import { NotFoundException } from '@nestjs/common';
import { BlogStatus } from '@prisma/client';
import { BlogsService } from './blogs.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('BlogsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: BlogsService;

  beforeEach(() => {
    prisma = createMockPrisma(['blogPost', 'blogCategory']);
    service = new BlogsService(prisma as any);
  });

  describe('createPost', () => {
    it('generates a slug from the title and sanitizes content', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(null); // slug free
      prisma.blogPost.create.mockImplementation(async ({ data }: any) => ({ id: 'p1', ...data }));

      await service.createPost({
        title: 'Elevator Door Faults!',
        content: '<p>ok</p><script>alert(1)</script>',
      } as any);

      const data = prisma.blogPost.create.mock.calls[0][0].data;
      expect(data.slug).toBe('elevator-door-faults');
      expect(data.content).toContain('ok');
      expect(data.content).not.toContain('<script');
      expect(data.status).toBe(BlogStatus.DRAFT);
      expect(data.publishedAt).toBeNull();
    });

    it('sets publishedAt when created as PUBLISHED', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(null);
      prisma.blogPost.create.mockImplementation(async ({ data }: any) => ({ id: 'p1', ...data }));

      await service.createPost({
        title: 'Hello',
        content: '<p>x</p>',
        status: BlogStatus.PUBLISHED,
      } as any);

      const data = prisma.blogPost.create.mock.calls[0][0].data;
      expect(data.publishedAt).toBeInstanceOf(Date);
    });

    it('appends a numeric suffix when the slug already exists', async () => {
      prisma.blogPost.findUnique
        .mockResolvedValueOnce({ id: 'other' }) // "hello" taken
        .mockResolvedValueOnce(null); // "hello-2" free
      prisma.blogPost.create.mockImplementation(async ({ data }: any) => ({ id: 'p1', ...data }));

      await service.createPost({ title: 'Hello', content: '<p>x</p>' } as any);

      expect(prisma.blogPost.create.mock.calls[0][0].data.slug).toBe('hello-2');
    });
  });

  describe('findAllPublic', () => {
    it('filters to PUBLISHED and paginates', async () => {
      prisma.blogPost.findMany.mockResolvedValue([]);
      prisma.blogPost.count.mockResolvedValue(0);

      await service.findAllPublic({ page: 2, limit: 5 });

      const args = prisma.blogPost.findMany.mock.calls[0][0];
      expect(args.where).toMatchObject({ status: BlogStatus.PUBLISHED });
      expect(args.skip).toBe(5);
      expect(args.take).toBe(5);
    });

    it('filters by category slug and featured', async () => {
      prisma.blogPost.findMany.mockResolvedValue([]);
      prisma.blogPost.count.mockResolvedValue(0);

      await service.findAllPublic({ categorySlug: 'news', featured: true });

      const where = prisma.blogPost.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({
        status: BlogStatus.PUBLISHED,
        isFeatured: true,
        category: { slug: 'news' },
      });
    });
  });

  describe('findBySlugPublic', () => {
    it('throws NotFound for missing/unpublished slug', async () => {
      prisma.blogPost.findFirst.mockResolvedValue(null);
      await expect(service.findBySlugPublic('nope')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.blogPost.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { slug: 'nope', status: BlogStatus.PUBLISHED },
        }),
      );
    });
  });

  describe('updatePost', () => {
    it('404s before attempting the update', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(null);
      await expect(service.updatePost('nope', { title: 'x' } as any)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.blogPost.update).not.toHaveBeenCalled();
    });

    it('sets publishedAt when transitioning to PUBLISHED for the first time', async () => {
      prisma.blogPost.findUnique.mockResolvedValue({ id: 'p1', title: 'T', publishedAt: null });
      prisma.blogPost.update.mockResolvedValue({ id: 'p1' });

      await service.updatePost('p1', { status: BlogStatus.PUBLISHED } as any);

      const data = prisma.blogPost.update.mock.calls[0][0].data;
      expect(data.publishedAt).toBeInstanceOf(Date);
    });
  });

  describe('removePost', () => {
    it('deletes and returns a confirmation message', async () => {
      prisma.blogPost.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.blogPost.delete.mockResolvedValue({ id: 'p1' });

      await expect(service.removePost('p1')).resolves.toEqual({
        message: 'Blog post deleted successfully',
      });
    });
  });

  describe('categories', () => {
    it('createCategory generates a slug from the name', async () => {
      prisma.blogCategory.findUnique.mockResolvedValue(null);
      prisma.blogCategory.create.mockImplementation(async ({ data }: any) => ({ id: 'c1', ...data }));

      await service.createCategory({ name: 'Maintenance Tips' } as any);
      expect(prisma.blogCategory.create.mock.calls[0][0].data.slug).toBe('maintenance-tips');
    });

    it('findCategories(true) filters to active', async () => {
      prisma.blogCategory.findMany.mockResolvedValue([]);
      await service.findCategories(true);
      expect(prisma.blogCategory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
    });
  });
});
