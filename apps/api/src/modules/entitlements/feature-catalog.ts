export type FeatureDomainGroup =
  | 'overview'
  | 'sales'
  | 'inventory'
  | 'purchases'
  | 'online_store'
  | 'blog'
  | 'crm_marketing'
  | 'ai_automation'
  | 'finance'
  | 'setup_hr';

export interface FeatureCatalogEntry {
  key: string;
  label: string;
  domain: FeatureDomainGroup;
  value_type: 'boolean' | 'number';
  description: string;
  metered_by_credits?: boolean;
}

/**
 * Canonical SaaS Feature & Quota Catalog dynamically rendered in the Platform Admin Plan Customizer
 * and enforced server-side via `@RequireEntitlement()` and `EntitlementsService`.
 */
export const FEATURE_CATALOG: ReadonlyArray<FeatureCatalogEntry> = [
  // 1. Overview & Channels
  { key: 'module_pos', label: 'Point of Sale (POS)', domain: 'overview', value_type: 'boolean', description: 'Retail counter POS with barcode scanning & thermal receipts' },
  { key: 'module_unified_inbox', label: 'Unified Social Inbox', domain: 'overview', value_type: 'boolean', description: 'Centralized Messenger, WhatsApp & Instagram customer chats' },

  // 2. Sales & Fulfillment
  { key: 'module_sales_orders', label: 'Sales Orders & Fulfillment', domain: 'sales', value_type: 'boolean', description: 'Full order lifecycle, packing slips & status workflows' },
  { key: 'module_returns_warranty', label: 'Returns & Warranty Claims', domain: 'sales', value_type: 'boolean', description: 'Product return workflows & warranty claim tracking' },
  { key: 'module_courier_automation', label: 'Courier Activity & Booking', domain: 'sales', value_type: 'boolean', description: 'Automated courier booking, AWB labels & delivery telemetry' },
  { key: 'module_incomplete_orders', label: 'Incomplete Orders Recovery', domain: 'sales', value_type: 'boolean', description: 'Capture & convert abandoned checkout leads' },

  // 3. Inventory & Warehousing
  { key: 'module_inventory_core', label: 'Products, Categories, Brands & Attributes', domain: 'inventory', value_type: 'boolean', description: 'Core catalog, variants, units & supplier directory' },
  { key: 'module_barcode_printing', label: 'Barcode Generator & Printing', domain: 'inventory', value_type: 'boolean', description: 'Generate & batch-print SKU barcode labels' },
  { key: 'module_stock_transfer', label: 'Multi-Outlet Stock Transfer', domain: 'inventory', value_type: 'boolean', description: 'Transfer stock across outlets & warehouses atomically' },

  // 4. Purchases
  { key: 'module_purchases', label: 'Purchase Orders & Returns', domain: 'purchases', value_type: 'boolean', description: 'Supplier purchase orders, receiving & purchase returns' },

  // 5. Online Store & Merchandising
  { key: 'module_online_store', label: 'Online Storefront & Theme Editor', domain: 'online_store', value_type: 'boolean', description: 'API-driven storefront, visual theme editor, hero sliders & custom pages' },
  { key: 'free_templates', label: 'Free Marketplace Templates', domain: 'online_store', value_type: 'boolean', description: 'Access all free ecommerce & blog templates' },
  { key: 'paid_templates', label: 'Paid & Exclusive Templates', domain: 'online_store', value_type: 'boolean', description: 'Unlock premium subscription-exclusive templates' },
  { key: 'module_flash_sales_combos', label: 'Flash Sales, Collections & Combo Offers', domain: 'online_store', value_type: 'boolean', description: 'Timed flash sales, curated collections & bundle combos' },
  { key: 'module_reviews_popups', label: 'Reviews, FAQs, Coupons & Pop-up Banners', domain: 'online_store', value_type: 'boolean', description: 'Customer ratings, promotional pop-ups, FAQs & coupon engine' },

  // 6. Editorial Blog & CMS
  { key: 'module_blog', label: 'Editorial Blog & CMS', domain: 'blog', value_type: 'boolean', description: 'Full blog publishing, block editor, categories, tags, authors & RSS' },
  { key: 'module_blog_scheduling', label: 'Scheduled Publishing & Editorial SEO', domain: 'blog', value_type: 'boolean', description: 'Schedule future posts, canonical overrides & Article JSON-LD' },

  // 7. CRM, Marketing & Visitor Analytics
  { key: 'module_crm_customers', label: 'CRM Customers, Contacts & Subscribers', domain: 'crm_marketing', value_type: 'boolean', description: 'Customer profiles, inquiries & newsletter subscribers' },
  { key: 'module_campaigns_segments', label: 'Audiences, Segments & Campaigns', domain: 'crm_marketing', value_type: 'boolean', description: 'Targeted email/SMS campaigns & audience segmentation', metered_by_credits: true },
  { key: 'module_meta_ads', label: 'Meta Ads & Pixel Attribution', domain: 'crm_marketing', value_type: 'boolean', description: 'Meta Conversions API, pixel events & ROAS tracking' },
  { key: 'module_visitor_analytics', label: 'Real-Time Visitor & Funnel Analytics', domain: 'crm_marketing', value_type: 'boolean', description: 'Live visitors, UTM sources, device/geo, checkout funnel & blog read depth' },
  { key: 'module_advanced_reports', label: 'Advanced BI Reports', domain: 'crm_marketing', value_type: 'boolean', description: 'Custom cohort, margin & retention reports' },

  // 8. AI & Visual Automations
  { key: 'module_ai_assistant', label: 'AI Assistant Copilot', domain: 'ai_automation', value_type: 'boolean', description: 'AI copywriting, catalog optimization & support copilot', metered_by_credits: true },
  { key: 'module_automations', label: 'Visual Workflow Automations', domain: 'ai_automation', value_type: 'boolean', description: 'Event-driven no-code automation workflows' },
  { key: 'module_ivr_calling_agent', label: 'IVR Automated Calling Agent', domain: 'ai_automation', value_type: 'boolean', description: 'Automated COD order confirmation voice calls', metered_by_credits: true },
  { key: 'module_fraud_checker', label: 'Cross-Courier Fraud Checker', domain: 'ai_automation', value_type: 'boolean', description: 'Customer delivery ratio & high-risk RTO scoring', metered_by_credits: true },

  // 9. Finance & Accounting
  { key: 'module_accounting', label: 'Full Accounting, Expenses, Dues & Loans', domain: 'finance', value_type: 'boolean', description: 'Accounts list, expenses, customer/supplier dues, equity, loans & transactions' },

  // 10. Setup, Domains, HR & Governance
  { key: 'custom_domain', label: 'Connect Custom Domain (BYOD)', domain: 'setup_hr', value_type: 'boolean', description: 'Connect existing custom domains with DNS verification & auto-SSL' },
  { key: 'domain_purchase_enabled', label: 'Buy Domains Inside Platform', domain: 'setup_hr', value_type: 'boolean', description: 'Search and register custom domains directly via registrar adapter' },
  { key: 'module_api_integrations', label: 'API Keys & Storefront API Access', domain: 'setup_hr', value_type: 'boolean', description: 'Custom webhook keys & external developer API access' },
  { key: 'module_shopify_sync', label: 'Connect Shopify / External Store Sync', domain: 'setup_hr', value_type: 'boolean', description: 'Import catalog & orders from Shopify or external APIs' },
  { key: 'module_data_import', label: 'Bulk CSV / Excel Data Import', domain: 'setup_hr', value_type: 'boolean', description: 'Bulk import products, customers & blog posts' },
  { key: 'module_hr_payroll', label: 'HR Attendance, Salary & Payroll', domain: 'setup_hr', value_type: 'boolean', description: 'Staff attendance tracking & monthly payroll management' },
  { key: 'module_activity_logs', label: 'Staff Activity & Audit Logs', domain: 'setup_hr', value_type: 'boolean', description: 'Immutable tenant staff activity & feedback logs' },

  // Numeric Quotas (-1 = Unlimited)
  { key: 'max_products', label: 'Max Products', domain: 'inventory', value_type: 'number', description: 'Maximum catalog SKUs (-1 for unlimited)' },
  { key: 'max_blog_posts', label: 'Max Blog Posts', domain: 'blog', value_type: 'number', description: 'Maximum published/draft blog articles (-1 for unlimited)' },
  { key: 'max_monthly_orders', label: 'Max Monthly Orders', domain: 'sales', value_type: 'number', description: 'Included monthly order quota (-1 for unlimited)' },
  { key: 'max_outlets', label: 'Max Outlets / Warehouses', domain: 'overview', value_type: 'number', description: 'Maximum physical outlets/POS counters' },
  { key: 'max_team_members', label: 'Max Team Members', domain: 'setup_hr', value_type: 'number', description: 'Maximum invited staff seats' },
  { key: 'max_domains', label: 'Max Custom Domains', domain: 'setup_hr', value_type: 'number', description: 'Maximum connected/purchased domains' },
  { key: 'max_storage_bytes', label: 'Media Storage Limit (Bytes)', domain: 'online_store', value_type: 'number', description: 'AWS S3 / R2 / Cloudinary media storage cap' },
  { key: 'included_monthly_credits', label: 'Included Monthly Credits', domain: 'ai_automation', value_type: 'number', description: 'Free monthly AI / IVR / SMS / Fraud credits granted on renewal' },
  { key: 'max_automation_runs', label: 'Max Monthly Automation Runs', domain: 'ai_automation', value_type: 'number', description: 'Monthly visual workflow execution limit (-1 for unlimited)' },
];
