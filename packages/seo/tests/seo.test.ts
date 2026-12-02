import { describe, expect, it } from 'bun:test';
import { buildCanonicalUrl, buildProductJsonLd, buildBlogPostingJsonLd } from '../src';

describe('@shopnix/seo — Domain-Aware Canonicals & JSON-LD', () => {
  it('builds verified custom-domain canonical URLs with optional hybrid /blog mount path', () => {
    expect(
      buildCanonicalUrl({
        primary_domain: 'brand.com',
        pathname: '/products/linen-shirt',
      })
    ).toBe('https://brand.com/products/linen-shirt');

    expect(
      buildCanonicalUrl({
        primary_domain: 'https://brand.com/',
        pathname: '/summer-lookbook',
        mount_path: '/blog',
      })
    ).toBe('https://brand.com/blog/summer-lookbook');
  });

  it('generates valid Product and BlogPosting JSON-LD schemas', () => {
    const prod = buildProductJsonLd({
      name: 'Cotton Panjabi',
      description: 'Handloom cotton',
      sku: 'PNJ-01',
      canonical_url: 'https://brand.com/products/cotton-panjabi',
      images: ['https://cdn.shopnix.app/p.webp'],
      price: 2450,
      currency: 'BDT',
      in_stock: true,
      brand_name: 'Brand',
    });
    expect(prod['@type']).toBe('Product');

    const post = buildBlogPostingJsonLd({
      headline: 'Launching Hybrid Commerce',
      description: 'How ecommerce + blog drives organic sales',
      canonical_url: 'https://brand.com/blog/hybrid-commerce',
      author_name: 'Editorial Desk',
      publisher_name: 'Brand',
      published_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });
    expect(post['@type']).toBe('BlogPosting');
  });
});
