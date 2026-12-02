export interface CanonicalUrlInput {
  primary_domain: string;
  pathname: string;
  mount_path?: string;
}

/**
 * Builds a domain-aware canonical URL ensuring verified custom domains are always used
 * instead of platform subdomains.
 */
export function buildCanonicalUrl(input: CanonicalUrlInput): string {
  const cleanHost = input.primary_domain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const cleanMount = input.mount_path
    ? `/${input.mount_path.replace(/^\/+|\/+$/g, '')}`
    : '';
  const cleanPath = input.pathname.startsWith('/') ? input.pathname : `/${input.pathname}`;
  const fullPath = `${cleanMount}${cleanPath === '/' && cleanMount ? '' : cleanPath}`;

  return `https://${cleanHost}${fullPath}`;
}

export interface ProductJsonLdInput {
  name: string;
  description: string;
  sku: string;
  canonical_url: string;
  images: string[];
  price: number;
  currency: string;
  in_stock: boolean;
  brand_name: string;
}

export function buildProductJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    description: input.description,
    sku: input.sku,
    image: input.images,
    brand: { '@type': 'Brand', name: input.brand_name },
    offers: {
      '@type': 'Offer',
      url: input.canonical_url,
      priceCurrency: input.currency,
      price: input.price,
      availability: input.in_stock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  };
}

export interface BlogPostingJsonLdInput {
  headline: string;
  description: string;
  canonical_url: string;
  image_url?: string;
  author_name: string;
  publisher_name: string;
  published_at: string;
  updated_at: string;
}

export function buildBlogPostingJsonLd(input: BlogPostingJsonLdInput): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: input.headline,
    description: input.description,
    mainEntityOfPage: input.canonical_url,
    ...(input.image_url ? { image: [input.image_url] } : {}),
    author: { '@type': 'Person', name: input.author_name },
    publisher: { '@type': 'Organization', name: input.publisher_name },
    datePublished: input.published_at,
    dateModified: input.updated_at,
  };
}
