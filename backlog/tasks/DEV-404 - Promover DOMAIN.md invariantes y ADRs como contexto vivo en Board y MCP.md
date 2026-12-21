---
id: DEV-404
title: "Promover DOMAIN.md, invariantes de negocio y ADRs como contexto vivo en Board y MCP"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-14'
updated_date: '2026-12-20'
labels: ["phase-3", "product-context", "domain", "mcp", "cockpit"]
dependencies: []
priority: high
type: feature
claimed_by: 'antigravity:a8d54622-4176-4852-9f11-84699b1c4764'
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Como primer slice vertical de la Fase 3 en `@gripm/board`, el glosario de dominio (`DOMAIN.md`), las reglas e invariantes de negocio (`.agents/rules/*.md`) y los Architecture Decision Records (`docs/adr/*.md`) deben promoverse a contexto vivo visible en el Cockpit web y consultable vía MCP antes de modificar código.

**Decisiones aprobadas por PO (Gate R1):**
- Exposición en UI mediante un Panel/Drawer dedicado accesible desde el Header y Command Palette (sin sumar una pestaña fija al Header).
- Lectura automática de `DOMAIN.md`, `docs/adr/*.md` y `.agents/rules/*.md` con degradación serena cuando alguno no existe.
- Acción opcional de scaffold para crear `DOMAIN.md` desde una plantilla estándar compatible cuando no existe en el repositorio (nunca sobrescribe un archivo existente).
- Módulos nuevos estrictamente acotados (< 500 LOC) y handlers MCP aislados en `scripts/mcpContextHandlers.ts` para no inflar `scripts/mcp-server.ts`.

**Alcance negativo (out of scope):**
- Editor Markdown completo en navegador para reglas o ADRs (siguen siendo local-first editados en Git).
- Cambios en `@gripm/playbook`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] Existe `server/services/productContextService.ts` que descubre y lee `DOMAIN.md`, `docs/adr/*.md` y `.agents/rules/*.md` dentro del repositorio activo con validación de containment de rutas y ofrece `scaffoldDomainMd()` seguro (falla con 409 si `DOMAIN.md` ya existe).
- [x] El servidor expone `GET /api/product-context` y `POST /api/product-context/scaffold-domain` en `server/routes/productContext.ts`, y el servidor MCP expone `gripm_get_product_context` en `scripts/mcpContextHandlers.ts`.
- [x] El Cockpit web ofrece `ProductContextModal.tsx` accesible desde Header (desktop y mobile) y Command Palette, con navegación entre Dominio, Invariantes/Reglas y ADRs, búsqueda rápida, estados vacíos serenos y botón para crear `DOMAIN.md` cuando falta.
- [x] Existen pruebas automatizadas dedicadas (`scripts/test-product-context.js`) integradas en `npm test` cubriendo descubrimiento, degradación con cero archivos, scaffold idempotente, containment de rutas y handler MCP.
<!-- AC:END -->
