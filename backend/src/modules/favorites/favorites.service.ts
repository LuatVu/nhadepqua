import { ownerActive } from '../../common/owner-active.js';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { PostListResponseDto } from '../posts/dto/post.dto.js';
import { PostEntity } from '../posts/post.entities.js';
import { PostsMapper } from '../posts/posts.mapper.js';

const MAX_FAVORITES = 500;

/** Saved posts (UC-LISTING-04). Only posts the public can see may be saved. */
@Injectable()
export class FavoritesService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly catalog: CatalogService,
    private readonly mapper: PostsMapper,
  ) {}

  async add(userId: string, publicId: number): Promise<void> {
    const [post]: { id: string }[] = await this.db.query(
      `SELECT id FROM posts WHERE public_id = $1 AND status = 'PUBLISHED' AND deleted_at IS NULL AND expires_at > now()
         AND ${ownerActive('posts.user_id')}`,
      [publicId],
    );
    if (!post) throw new AppException('POST_NOT_FOUND', 'Không tìm thấy tin đăng.', HttpStatus.NOT_FOUND);
    const [{ total }]: { total: number }[] = await this.db.query(
      'SELECT count(*)::int AS total FROM post_favorites WHERE user_id = $1',
      [userId],
    );
    if (total >= MAX_FAVORITES) {
      throw new AppException('FAVORITES_FULL', `Bạn chỉ lưu được tối đa ${MAX_FAVORITES} tin.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await this.db.query(
      'INSERT INTO post_favorites (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [userId, post.id],
    );
  }

  async remove(userId: string, publicId: number): Promise<void> {
    await this.db.query(
      'DELETE FROM post_favorites f USING posts p WHERE f.post_id = p.id AND f.user_id = $1 AND p.public_id = $2',
      [userId, publicId],
    );
  }

  /** Public IDs of every saved post, for the hearts on listing pages. */
  async ids(userId: string): Promise<number[]> {
    const rows: { public_id: string }[] = await this.db.query(
      `SELECT p.public_id FROM post_favorites f JOIN posts p ON p.id = f.post_id
       WHERE f.user_id = $1 AND p.deleted_at IS NULL`,
      [userId],
    );
    return rows.map((row) => Number(row.public_id));
  }

  /** Saved posts still visible, most recently saved first. */
  async list(userId: string, page: number, pageSize: number): Promise<PostListResponseDto> {
    const visible = `f.user_id = $1 AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND p.expires_at > now()`;
    const [pageRows, [{ total }], snapshot] = await Promise.all([
      this.db.query(
        `SELECT p.id FROM post_favorites f JOIN posts p ON p.id = f.post_id
         WHERE ${visible} ORDER BY f.created_at DESC, p.id LIMIT $2 OFFSET $3`,
        [userId, pageSize, (page - 1) * pageSize],
      ) as Promise<{ id: string }[]>,
      this.db.query(
        `SELECT count(*)::int AS total FROM post_favorites f JOIN posts p ON p.id = f.post_id WHERE ${visible}`,
        [userId],
      ) as Promise<{ total: number }[]>,
      this.catalog.get(),
    ]);
    const ids = pageRows.map((row) => row.id);
    const posts = ids.length ? await this.db.getRepository(PostEntity).findBy({ id: In(ids) }) : [];
    const byId = new Map(posts.map((post) => [post.id, post]));
    return {
      data: ids.flatMap((id) => {
        const post = byId.get(id);
        return post ? [this.mapper.summary(post, snapshot)] : [];
      }),
      meta: { page, pageSize, total },
    };
  }
}
