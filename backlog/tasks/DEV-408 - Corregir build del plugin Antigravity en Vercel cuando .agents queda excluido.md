---
id: DEV-408
title: "Corregir build del plugin Antigravity en Vercel cuando .agents queda excluido"
status: done
releasedAt: "v1.13.0"
created_date: '2026-12-20'
updated_date: '2026-12-20'
milestone: "1.13.0"
labels: ["deploy", "build", "antigravity", "vercel"]
dependencies: ["DEV-380"]
priority: high
type: fix
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
El build de producción en Vercel falla porque `.vercelignore` excluye `.agents/` para no subir el playbook privado, pero `scripts/build-antigravity-plugin.js` exige estrictamente `.agents/skills/gripm/SKILL.md`. Hacer que el builder use `skills/gripm/SKILL.md` (artefacto generado y versionado, incluido en el upload) como fallback cuando la copia canónica no está presente, manteniendo el comportamiento local y la validación estricta si faltan ambas.

**Alcance negativo (out of scope):**
- Cambiar `.vercelignore` o subir contenido privado de `.agents/` a Vercel.
- Modificar el bundle publicado de `@gripm/board@1.13.0`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria

<!-- AC:BEGIN -->
- [x] `buildPluginBundle` usa `skills/gripm/SKILL.md` como fuente cuando `.agents/skills/gripm/SKILL.md` no existe y falla si faltan ambas.
- [x] `npm run build` y las pruebas del plugin Antigravity pasan en local sin regresiones.
- [x] `npm run deploy:prod` completa en Vercel y `https://gripm.vercel.app` sirve los assets del bundle 1.13.0.
<!-- AC:END -->
