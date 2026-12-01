# Shopnix — Template Marketplace & Safe API-Driven Theme Architecture

## 1. Zero-Code-Duplication Template Philosophy

Shopnix **never** copies frontend React source code into tenant databases or deploys a separate codebase per standard tenant. Instead:
- **Main SaaS Control Plane** owns the **Template Marketplace Registry** (`templates` & `template_versions` in `platform_main`).
- **Repo 3 (`tenant-ecommerce-storefront`)** and **Repo 4 (`tenant-blog-frontend`)** contain compiled, versioned React template renderers mapped by a trusted `renderer_key` (e.g., `ecom_minimal_luxe`, `ecom_brikvent_fast`, `blog_editorial_serif`, `blog_magazine_grid`).
- Each tenant's dedicated database stores **only declarative JSON theme configuration** (`themes` collection) validated against the template version's `config_json_schema`.

---

## 2. Template Marketplace Tiers & Access Control

| Pricing Tier | Access Rule (Server-Enforced) |
|---|---|
| `free` | Available to all active tenants matching `supported_website_types` |
| `paid` | Requires one-time `template_purchase` payment record in `platform_main.payments` OR `premium_templates_pass` add-on |
| `subscription_exclusive` | Requires `entitlements.paid_templates === true` and matching `required_entitlements` |

A tenant **cannot** activate a restricted template by forging `template_id` in `POST /api/v1/merchant/templates/:id/install`; `TemplateAccessService` verifies entitlements and purchase ledger records server-side before creating/activating the tenant's `themes` document.

---

## 3. Safe Declarative Theme Configuration & Non-Destructive Upgrades

Every `themes` document in `tenant_{id}_{slug}` adheres to a strict JSON schema:
```json
{
  "template_slug": "ecom_minimal_luxe",
  "template_version": "1.2.0",
  "config_version": 4,
  "colors": {
    "primary": "#0f172a",
    "accent": "#e11d48",
    "background": "#ffffff",
    "surface": "#f8fafc",
    "text": "#0f172a"
  },
  "typography": {
    "heading_font": "Plus Jakarta Sans",
    "body_font": "Inter"
  },
  "logo_url": "https://cdn.shopnix.app/tenants/tnt_01/logo.webp",
  "favicon_url": "https://cdn.shopnix.app/tenants/tnt_01/favicon.ico",
  "homepage_sections": [
    { "id": "sec_hero_1", "type": "hero_banner", "enabled": true, "props": { "headline": "Summer Collection", "cta_label": "Shop Now", "cta_href": "/products" } },
    { "id": "sec_feat_1", "type": "featured_products", "enabled": true, "props": { "limit": 8, "columns": 4 } }
  ]
}
```

### Security & Upgrade Guarantees
- **Zero Arbitrary JavaScript Execution:** No `<script>` injection, no `eval()`, no unsanitized `dangerouslySetInnerHTML` from theme JSON. All rich text in blog/pages is sanitized server-side via strict HTML allowlists.
- **Non-Destructive Theme Upgrades:** Upgrading from `1.1.0` → `1.2.0` merges new schema defaults without overwriting customized `colors`, `logo_url`, `navigation`, or `homepage_sections`, and snapshots `config_version` for 1-click rollback.
- **Enterprise Dedicated Hosting Hook:** Enterprise tenants needing fully custom React codebases can optionally deploy an isolated frontend instance pointing to the exact same `/api/v1/storefront/*` APIs.
