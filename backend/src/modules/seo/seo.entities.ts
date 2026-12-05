import { Column, Entity, PrimaryColumn } from 'typeorm';
import { bigintTransformer } from '../../database/transformers.js';

@Entity('seo_redirects')
export class SeoRedirectEntity {
  @PrimaryColumn('text', { name: 'from_path' }) fromPath: string;
  @Column('text', { name: 'to_path', nullable: true }) toPath: string | null;
  @Column('smallint', { name: 'status_code' }) statusCode: 301 | 308 | 410;
  @Column('bigint', { transformer: bigintTransformer }) hits: number;
}
