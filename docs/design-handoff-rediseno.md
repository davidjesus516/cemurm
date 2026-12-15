# Brief de handoff — rediseño de interfaces con diseñador externo (Penpot)

Documento para quien diseña las pantallas fuera del código. La mesa de diseño es
**Penpot**; la verdad de implementación sigue siendo el código + este sistema
visual. Cada pantalla se trabaja en este orden: diseño en Penpot → aprobación →
implementación en React con tokens → gate visual → revisión sobre la pantalla real.

- Fuente visual única del repo: `skills/cemurm-visual-system/SKILL.md`
- Tokens (única fuente): bloque `@theme` en `src/app/index.css`
- Gate que nadie puede saltear: `bash scripts/check-visual-contract.sh`

## 1. Tokens de color

Un solo acento, siempre: **`cem.amber`**, y solo en el logo, el CTA primario y el
estado activo/seleccionado. Ningún color nuevo entra sin revisión explícita.

### Tema oscuro (default de la app)

| Token | Valor | Uso |
|---|---|---|
| `cem.base` | `#0f172a` | Fondo app |
| `cem.surface` | `#1e293b` | Superficies/cartas |
| `cem.elevated` | `#334155` | Elevado sobre surface |
| `cem.hover` | `#475569` | Hover |
| `cem.text` | `#f8fafc` | Texto principal |
| `cem.secondary` | `#94a3b8` | Texto secundario (solo sobre base/surface) |
| `cem.secondary-elevated` | `#cbd5e1` | Texto secundario sobre elevated/hover |
| `cem.amber` | `#f59e0b` | **Único acento** (CTA primario, activo, logo) |
| `cem.coral` | `#f97316` | Estado (chart-5) |
| `cem.emerald` | `#10b981` | Éxito (chart-3) |
| `cem.rose` | `#f43f5e` | Error (chart-4) |
| `cem.sky` | `#0ea5e9` | Estado (chart-2) |

### Tema claro (admin)

| Token | Valor |
|---|---|
| `cem.base` | `#f8fafc` |
| `cem.surface` | `#ffffff` |
| `cem.elevated` | `#f1f5f9` |
| `cem.hover` | `#e2e8f0` |
| `cem.text` | `#0f172a` |
| `cem.secondary` | `#475569` |
| `cem.secondary-elevated` | `#334155` |
| `cem.amber` | `#92400e` (más oscuro: lleva texto claro encima) |
| `cem.coral` / `emerald` / `rose` / `sky` | `#9a3412` / `#065f46` / `#9f1239` / `#075985` |

### Superficie de proyección (Stage / Overlay) — paleta separada

| Token | Valor |
|---|---|
| `cem.stage.bg` | `#000000` |
| `cem.stage.chord` | `#f59e0b` |
| `cem.stage.lyric` | `#f8fafc` |
| `cem.stage.section` | `#94a3b8` |
| `cem.stage.dim` | `#1e293b` |

Reglas que salen de estos tokens:

- **Contraste mínimo 4.5:1** para texto (AA). `cem.secondary` sobre
  `elevated`/`hover` NO llega (4.04:1 / 2.96:1): por eso existe
  `cem.secondary-elevated`. En el diseño: texto secundario sobre una superficie
  elevada se dibuja con ese token, no con el secundario común.
- Coral/emerald/rose/sky son **vocabulario de estado** (gráficos, éxito, error),
  nunca decoración ni segundos acentos.
- Tipografía: **Inter** primero (`ui-sans-serif, system-ui, sans-serif` de respaldo).

## 2. Tiers — la regla más importante de este rediseño

Cada superficie tiene un tier. Estilizar un tier 3 como si fuera tier 1 es
exactamente el defecto que este sistema existe para prevenir.

| La superficie es | Tier | Lenguaje | Radio/profundidad |
|---|---|---|---|
| Nav, settings, diálogos, formularios, auth, estados vacíos | 1 | macOS completo | Escala completa, materiales permitidos |
| Listas de canciones/setlists, tablas, editores | 2 | Parcial | Más ajustado; sin material ni sombra decorativa |
| Stage Mode — la tablet del músico (`/setlists/:id/stage`) | 3a | Completo | Radio y profundidad correctos acá |
| Overlay / proyector OBS (`/overlay/:token`, `/external-display`, `/projection/display`, `/audience/:token`) | 3b | **Ninguno** | Ninguno. **Chrome-free** |

- **Tier 3b (proyector)**: sin radio, sin sombra, sin translucencia, sin
  gradientes, sin anotaciones personales. Solo la paleta `cem.stage.*`. Se lee a
  distancia en un cuarto oscuro: en el diseño solo se trabaja jerarquía de
  contenido (tamaño/peso de texto), nunca chrome.
- **Tier 2**: sobrio. Nada de materiales tipo vidrio ni sombras decorativas.
- **El shell** (barra flotante, su panel, el marco de página y el footer) es
  tier 1 y es el marco que hereda todo lo demás: un defecto ahí nunca es "solo
  chrome". El shell **no se rediseña en esta etapa** (hay PRs abiertos de nav/shell).

## 3. Contrato de uso (no negociable en el mock)

- **Targets táctiles ≥ 44×44 px** en todo control.
- **Inputs de texto ≥ 16 px** en teléfono (abajo de eso, iOS hace zoom al focusear).
- Alto de página completa con `dvh`, nunca `100vh`; la barra superior y el footer
  pagan los insets seguros (notch/gesto): dejá aire en los bordes, no pegues
  controles al borde físico.
- **Sin librería de animación**: el movimiento es CSS nativo y respeta
  `prefers-reduced-motion`. En Penpot el movimiento se anota como nota, no se
  prototipa como video.
- Nada de colores literales por fuera de la tabla de tokens: si un mock necesita
  un color que no está, se pide como token nuevo (revisión), no se dibuja suelto.

## 4. Pantallas candidatas (rutas reales, `src/app/router.jsx`)

### Piloto — tier 1, sin PRs abiertos encima

- **Settings**: `/settings`, `/settings/accounts`, `/settings/storage`
  (`src/features/settings/pages/Settings.jsx`, `AccountSettings.jsx`, `Storage.jsx`
  + tarjetas de importar/exportar/borrar cuenta). Acotada, tier 1 completo y sin
  trabajo en curso: es la pantalla para estrenar el flujo.

### Siguientes tier 1

- `/onboarding/setup` (Setup + walkthroughs)
- `/notifications`
- `/organizations` y `/organization/members` (formularios admin)
- `/profile/:userId`, `/auth`, estados vacíos de las listas

### Tier 2 (después del piloto)

- `/songs`, `/songs/:id`, `/setlists`, `/setlists/:id` (listas y editores)
- `/services`, `/rehearsals`, `/gigs`, `/bandmates`, `/library`, `/analytics/*`
  (tablas: filas antes que gráficos)

### Tier 3 (solo con el brief de tier presente)

- **3a**: `/setlists/:id/stage` (StageMode) — profundidad y radio permitidos.
- **3b**: `/overlay/:token`, `/external-display`, `/projection/display`,
  `/audience/:token` — chrome-free, solo `cem.stage.*`.

### Excluidas por ahora (no rediseñar hasta que mergeen sus PRs)

- Home/dashboard/shell/nav: pila `home-editor` (#573–#588), widgets (#602),
  shell-safe-areas (#565), nav-gate (#564).
- Diálogos de confirmación: #604/#605.

## 5. Entregable por pantalla en Penpot

1. Un frame por pantalla y por viewport clave: **390 (móvil) y 1440 (desktop)**
   mínimo; idealmente también 320, 430 y 768.
2. Estados como frames separados: cargando, vacío, error (cuando apliquen).
3. Anotar qué token `cem.*` lleva cada bloque (ej.: "botón primario → `cem.amber`").
4. Notas de no-objetivo: qué NO se toca en esta pantalla.
5. Exportar captura de la propuesta para adjuntar al PR de implementación.

## 6. Proceso

Una ventana por vez (loop del sistema visual): se diseña, se implementa, se
verifican mediciones en los 5 viewports (sin overflow horizontal, targets ≥44px,
inputs ≥16px, nada clippeado abierto/cerrado) y **la ventana se aprueba antes del
commit**; recién entonces se commitea como unidad y se abre su slice. Nada de
rediseñar todo el sistema de una vez.
