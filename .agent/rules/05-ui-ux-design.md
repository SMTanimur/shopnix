# 05 - Anti-Slop UI/UX, Copywriting & Motion Engineering Rules

Adapted from `miqdadbadjuber/anti-slop` + Magic UI + Motion Brew MCP standards.

## 1. Anti-Slop Negative Filters (Strictly Banned)
- **No Generic AI Aesthetics:** Never default to cliché purple/indigo neon gradients, random floating sparkle emojis, or bloated 3-column filler bento grids.
- **No Fake Copywriting or Invented Metrics:** Never generate robotic SaaS filler (*"Supercharge your workflow with AI-powered synergy"*), fake testimonials, or fabricated customer logos. Write concrete, product-specific copy.
- **No Default Uncustomized Component Dump:** Use `shadcn/ui` + Radix UI as accessible structural primitives, styled with our distinct design tokens (`packages/ui`).
- **No Unnecessary Client Components:** Use Next.js Server Components by default; add `'use client'` only to leaf interactive controls (forms, drawers, charts, modals).

## 2. Motion & Visual Craft
- Use **Motion Brew MCP** (`motion-brew`) and **Magic UI** selectively for purposeful transitions, tactile micro-interactions, and clear state feedback.
- Every animation MUST respect `prefers-reduced-motion: reduce` and preserve Lighthouse 90+ mobile/desktop performance.
- Always use `tabular-nums` on monetary values, stock quantities, analytics KPIs, and timestamps.
- Every view must handle **Loading (Skeleton)**, **Empty**, **Error (Retry)**, and **Success** states cleanly in both Light Mode and Dark Mode with WCAG AA contrast.
