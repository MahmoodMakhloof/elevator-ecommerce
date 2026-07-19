import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BlogStatus } from '@prisma/client';
import { BlogsService } from './blogs.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { CreateBlogCategoryDto } from './dto/create-blog-category.dto';
import { UpdateBlogCategoryDto } from './dto/update-blog-category.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('blog')
@Controller()
export class BlogsController {
  constructor(private readonly blogs: BlogsService) {}

  // ----------------------------------------------------------- public
  @Public()
  @Get('blog-posts')
  @ApiOperation({ summary: 'List published blog posts (public)' })
  @ApiQuery({ name: 'categorySlug', required: false })
  @ApiQuery({ name: 'featured', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listPublic(
    @Query('categorySlug') categorySlug?: string,
    @Query('featured') featured?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.blogs.findAllPublic({
      categorySlug,
      featured: featured === 'true',
      page: page ? +page : undefined,
      limit: limit ? +limit : undefined,
    });
  }

  @Public()
  @Get('blog-posts/slug/:slug')
  @ApiOperation({ summary: 'Get a published post by slug (public)' })
  bySlug(@Param('slug') slug: string) {
    return this.blogs.findBySlugPublic(slug);
  }

  @Public()
  @Get('blog-categories')
  @ApiOperation({ summary: 'List active blog categories (public)' })
  publicCategories() {
    return this.blogs.findCategories(true);
  }

  // ----------------------------------------------------- admin: posts
  @Get('blog-posts/admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all posts incl. drafts (Admin)' })
  @ApiQuery({ name: 'status', required: false, enum: BlogStatus })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  listAdmin(
    @Query('status') status?: BlogStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.blogs.findAllAdmin({
      status,
      page: page ? +page : undefined,
      limit: limit ? +limit : undefined,
    });
  }

  @Get('blog-posts/admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a post by id (Admin)' })
  getAdmin(@Param('id') id: string) {
    return this.blogs.findOneAdmin(id);
  }

  @Post('blog-posts')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a blog post (Admin)' })
  createPost(@Body() dto: CreateBlogPostDto) {
    return this.blogs.createPost(dto);
  }

  @Patch('blog-posts/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a blog post (Admin)' })
  updatePost(@Param('id') id: string, @Body() dto: UpdateBlogPostDto) {
    return this.blogs.updatePost(id, dto);
  }

  @Delete('blog-posts/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a blog post (Admin)' })
  removePost(@Param('id') id: string) {
    return this.blogs.removePost(id);
  }

  // ------------------------------------------------ admin: categories
  @Get('blog-categories/admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all blog categories (Admin)' })
  adminCategories() {
    return this.blogs.findCategories(false);
  }

  @Post('blog-categories')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a blog category (Admin)' })
  createCategory(@Body() dto: CreateBlogCategoryDto) {
    return this.blogs.createCategory(dto);
  }

  @Patch('blog-categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a blog category (Admin)' })
  updateCategory(@Param('id') id: string, @Body() dto: UpdateBlogCategoryDto) {
    return this.blogs.updateCategory(id, dto);
  }

  @Delete('blog-categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a blog category (Admin)' })
  removeCategory(@Param('id') id: string) {
    return this.blogs.removeCategory(id);
  }
}
